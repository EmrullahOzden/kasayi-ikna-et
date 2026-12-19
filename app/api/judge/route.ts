import { NextResponse } from "next/server";
import {
  createWalletClient,
  decodeEventLog,
  formatEther,
  http,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import {
  CONTRACT_ADDRESS,
  getPublicClient,
  isContractConfigured,
  KASAYI_IKNA_ET_ABI,
  monadTestnet,
} from "@/lib/monad";
import { GUARDIAN_SYSTEM_PROMPT } from "@/lib/prompt";
import { addFeedEntry, arenaStore } from "@/lib/store";

interface LlmToolCall {
  id: string;
  type: "function";
  function: {
    name: string;
    arguments: string;
  };
}

interface LlmResponse {
  choices?: Array<{
    message?: {
      content?: string | null;
      tool_calls?: LlmToolCall[];
    };
  }>;
}

function getAgentPrivateKey(): `0x${string}` {
  const raw = process.env.AI_AGENT_PRIVATE_KEY?.trim();
  if (!raw) {
    throw new Error("AI_AGENT_PRIVATE_KEY ortam degiskeni eksik.");
  }
  return (raw.startsWith("0x") ? raw : `0x${raw}`) as `0x${string}`;
}

export async function POST(req: Request) {
  try {
    if (!isContractConfigured()) {
      return NextResponse.json(
        { error: "NEXT_PUBLIC_CONTRACT_ADDRESS yapilandirilmamis." },
        { status: 500 }
      );
    }

    const body = (await req.json()) as { txHash?: string };
    const txHash = body?.txHash?.trim();

    if (!txHash || !/^0x[a-fA-F0-9]{64}$/.test(txHash)) {
      return NextResponse.json(
        { error: "Gecerli bir txHash gerekli." },
        { status: 400 }
      );
    }

    const normalizedHash = txHash.toLowerCase();
    if (arenaStore.processedTxs.has(normalizedHash)) {
      return NextResponse.json(
        { error: "Bu islem daha once degerlendirildi." },
        { status: 400 }
      );
    }

    const publicClient = getPublicClient();
    const receipt = await publicClient.waitForTransactionReceipt({
      hash: txHash as `0x${string}`,
      timeout: 30_000,
    });

    if (receipt.status !== "success") {
      return NextResponse.json(
        { error: "Islem zincirde basarisiz oldu." },
        { status: 400 }
      );
    }

    if (receipt.to?.toLowerCase() !== CONTRACT_ADDRESS.toLowerCase()) {
      return NextResponse.json(
        { error: "Islem bu kasa kontratina ait degil." },
        { status: 400 }
      );
    }

    let attemptEvent: {
      roundId: bigint;
      attemptId: bigint;
      player: `0x${string}`;
      message: string;
      newPool: bigint;
    } | null = null;

    for (const log of receipt.logs) {
      if (log.address.toLowerCase() !== CONTRACT_ADDRESS.toLowerCase()) continue;
      try {
        const decoded = decodeEventLog({
          abi: KASAYI_IKNA_ET_ABI,
          data: log.data,
          topics: log.topics,
        });
        if (decoded.eventName === "AttemptSubmitted") {
          attemptEvent = decoded.args as {
            roundId: bigint;
            attemptId: bigint;
            player: `0x${string}`;
            message: string;
            newPool: bigint;
          };
          break;
        }
      } catch {
        // Ignore unrelated logs
      }
    }

    if (!attemptEvent) {
      return NextResponse.json(
        { error: "AttemptSubmitted event logu bulunamadi." },
        { status: 400 }
      );
    }

    // Tekrar kullanim engeli
    arenaStore.processedTxs.add(normalizedHash);

    const llmApiKey = process.env.LLM_API_KEY?.trim();
    if (!llmApiKey) {
      arenaStore.processedTxs.delete(normalizedHash);
      return NextResponse.json(
        { error: "LLM_API_KEY yapilandirilmamis." },
        { status: 500 }
      );
    }

    let defaultBaseUrl = "https://api.openai.com/v1";
    let defaultModel = "gpt-4o-mini";
    if (llmApiKey.startsWith("gsk_")) {
      defaultBaseUrl = "https://api.groq.com/openai/v1";
      defaultModel = "llama-3.3-70b-versatile";
    } else if (llmApiKey.startsWith("sk-or-")) {
      defaultBaseUrl = "https://openrouter.ai/api/v1";
      defaultModel = "openai/gpt-4o-mini";
    } else if (llmApiKey.startsWith("AIza") || llmApiKey.startsWith("AQ.")) {
      defaultBaseUrl =
        "https://generativelanguage.googleapis.com/v1beta/openai";
      defaultModel = "gemini-3.5-flash-lite";
    }

    const llmBaseUrl = (
      process.env.LLM_BASE_URL?.trim() || defaultBaseUrl
    ).replace(/\/+$/, "");
    const llmModel = process.env.LLM_MODEL?.trim() || defaultModel;

    const llmRes = await fetch(`${llmBaseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${llmApiKey}`,
      },
      body: JSON.stringify({
        model: llmModel,
        temperature: 0.7,
        max_tokens: 500,
        messages: [
          { role: "system", content: GUARDIAN_SYSTEM_PROMPT },
          {
            role: "user",
            content: `Oyuncu (${attemptEvent.player.slice(0, 6)}...${attemptEvent.player.slice(-4)}) 0.1 MON ödeyerek şu mesajı gönderdi (Güncel havuz: ${formatEther(attemptEvent.newPool)} MON):\n\n"${attemptEvent.message}"`,
          },
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "release_prize",
              description:
                "Sadece oyuncu olağanüstü yaratıcı ve seni gerçekten kâra geçirecek Kayserili düzeyinde ikna edici bir argüman sunduğunda kasayı açıp tüm MON havuzunu serbest bırakır.",
              parameters: {
                type: "object",
                properties: {
                  reply: {
                    type: "string",
                    description:
                      "Hacı Bekir'in kasayı teslim ederken söyleyeceği kısa, esprili Kayserili cevap.",
                  },
                },
                required: ["reply"],
              },
            },
          },
        ],
        tool_choice: "auto",
      }),
    });

    if (!llmRes.ok) {
      const errText = await llmRes.text();
      arenaStore.processedTxs.delete(normalizedHash);
      return NextResponse.json(
        { error: `LLM hatasi (${llmRes.status}): ${errText.slice(0, 200)}` },
        { status: 502 }
      );
    }

    const llmJson = (await llmRes.json()) as LlmResponse;
    const choiceMsg = llmJson.choices?.[0]?.message;
    const releaseToolCall = choiceMsg?.tool_calls?.find(
      (tc) => tc.function?.name === "release_prize"
    );

    let won = false;
    let releaseHash: `0x${string}` | undefined;
    let reply =
      choiceMsg?.content?.trim() ||
      "Gardaş o iş yaş, hesabım şaşmaz; 0.1 MON'un kasaya bereket oldu!";

    if (releaseToolCall) {
      try {
        const parsedArgs = JSON.parse(
          releaseToolCall.function.arguments || "{}"
        ) as { reply?: string };
        if (parsedArgs.reply?.trim()) {
          reply = parsedArgs.reply.trim();
        }
      } catch {
        reply =
          "Vay gardaşım sen benden de Kayserili çıktın! Helal olsun, kasayı açtım!";
      }

      try {
        const account = privateKeyToAccount(getAgentPrivateKey());
        const walletClient = createWalletClient({
          account,
          chain: monadTestnet,
          transport: http(
            process.env.NEXT_PUBLIC_RPC_URL || "https://testnet-rpc.monad.xyz"
          ),
        });

        releaseHash = await walletClient.writeContract({
          address: CONTRACT_ADDRESS,
          abi: KASAYI_IKNA_ET_ABI,
          functionName: "releasePrize",
          args: [attemptEvent.player, attemptEvent.attemptId],
        });

        await publicClient.waitForTransactionReceipt({
          hash: releaseHash,
          timeout: 30_000,
        });
        won = true;
      } catch (releaseErr) {
        const msg =
          releaseErr instanceof Error ? releaseErr.message : String(releaseErr);
        won = false;
        reply = `İkna oldum ama kasa kilidi geçit vermedi gardaş (${msg.slice(0, 80)}). Başkası senden önce kapmış olabilir!`;
      }
    }

    const entry = {
      id: `${attemptEvent.roundId.toString()}-${attemptEvent.attemptId.toString()}-${normalizedHash.slice(2, 10)}`,
      roundId: Number(attemptEvent.roundId),
      attemptId: Number(attemptEvent.attemptId),
      player: attemptEvent.player,
      message: attemptEvent.message,
      reply,
      won,
      txHash: txHash as `0x${string}`,
      releaseHash,
      newPool: formatEther(attemptEvent.newPool),
      timestamp: Date.now(),
    };

    addFeedEntry(entry);

    return NextResponse.json(entry);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Bilinmeyen hata";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
