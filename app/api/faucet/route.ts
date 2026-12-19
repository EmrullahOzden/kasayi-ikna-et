import { NextResponse } from "next/server";
import { createWalletClient, http, isAddress, parseEther } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { getPublicClient, monadTestnet } from "@/lib/monad";
import { arenaStore } from "@/lib/store";

function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0].trim();
  }
  const realIp = req.headers.get("x-real-ip");
  if (realIp) return realIp.trim();
  return "unknown";
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { address?: string };
    const address = body?.address?.trim();

    if (!address || !isAddress(address)) {
      return NextResponse.json(
        { error: "Gecerli bir EVM adresi gerekli." },
        { status: 400 }
      );
    }

    const normalizedAddress = address.toLowerCase();
    const clientIp = getClientIp(req);

    if (arenaStore.faucetAddresses.has(normalizedAddress)) {
      return NextResponse.json(
        { error: "Bu cuzdan daha once ucretsiz MON aldi." },
        { status: 429 }
      );
    }

    // 1) Oncelikle Monad resmi devnads faucet uzerinden 1 MON talep et (agent bakiyesini korur)
    try {
      const upstream = await fetch("https://agents.devnads.com/v1/faucet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chainId: 10143, address }),
      });
      if (upstream.ok) {
        const data = (await upstream.json()) as {
          txHash?: string;
          hash?: string;
        };
        const publicClient = getPublicClient();
        const txCandidate = data.txHash || data.hash;
        if (txCandidate && /^0x[a-fA-F0-9]{64}$/.test(txCandidate)) {
          await publicClient
            .waitForTransactionReceipt({
              hash: txCandidate as `0x${string}`,
              timeout: 15_000,
            })
            .catch(() => null);
        } else {
          for (let i = 0; i < 14; i++) {
            const bal = await publicClient.getBalance({
              address: address as `0x${string}`,
            });
            if (bal > BigInt(0)) break;
            await new Promise((r) => setTimeout(r, 600));
          }
        }
        arenaStore.faucetAddresses.add(normalizedAddress);
        return NextResponse.json({
          txHash: txCandidate || "monad-faucet",
          amount: "1.0",
        });
      }
    } catch {
      // Upstream faucet ulasilamazsa agent cuzdanina dus
    }

    // 2) Fallback: AI_AGENT_PRIVATE_KEY cuzdanindan 0.5 MON gonder
    if (clientIp !== "unknown" && arenaStore.faucetIps.has(clientIp)) {
      return NextResponse.json(
        { error: "Bu ag/IP uzerinden daha once ucretsiz MON alindi." },
        { status: 429 }
      );
    }

    const rawKey = process.env.AI_AGENT_PRIVATE_KEY?.trim();
    if (!rawKey) {
      return NextResponse.json(
        { error: "AI_AGENT_PRIVATE_KEY yapilandirilmamis." },
        { status: 500 }
      );
    }

    const privateKey = (
      rawKey.startsWith("0x") ? rawKey : `0x${rawKey}`
    ) as `0x${string}`;
    const account = privateKeyToAccount(privateKey);

    const walletClient = createWalletClient({
      account,
      chain: monadTestnet,
      transport: http(
        process.env.NEXT_PUBLIC_RPC_URL || "https://testnet-rpc.monad.xyz"
      ),
    });

    const txHash = await walletClient.sendTransaction({
      to: address as `0x${string}`,
      value: parseEther("0.5"),
      gas: BigInt(21000),
    });

    const publicClient = getPublicClient();
    await publicClient.waitForTransactionReceipt({
      hash: txHash,
      timeout: 30_000,
    });

    arenaStore.faucetAddresses.add(normalizedAddress);
    if (clientIp !== "unknown") {
      arenaStore.faucetIps.add(clientIp);
    }

    return NextResponse.json({ txHash, amount: "0.5" });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Faucet hatasi";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
