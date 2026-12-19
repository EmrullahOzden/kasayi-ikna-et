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
        { error: "Bu cuzdan daha once ucretsiz 0.5 MON aldi." },
        { status: 429 }
      );
    }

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

    return NextResponse.json({ txHash });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Faucet hatasi";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
