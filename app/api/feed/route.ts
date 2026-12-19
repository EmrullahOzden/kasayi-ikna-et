import { connection, NextResponse } from "next/server";
import { formatEther, parseAbiItem } from "viem";
import {
  CONTRACT_ADDRESS,
  getPublicClient,
  isContractConfigured,
  KASAYI_IKNA_ET_ABI,
  ZERO_ADDRESS,
} from "@/lib/monad";
import { type FeedEntry, getFeedEntries } from "@/lib/store";

const ATTEMPT_EVENT = parseAbiItem(
  "event AttemptSubmitted(uint256 indexed roundId, uint256 indexed attemptId, address indexed player, string message, uint256 newPool)"
);

export async function GET() {
  await connection();
  const memoryFeed = getFeedEntries();

  if (!isContractConfigured()) {
    return NextResponse.json({
      contractConfigured: false,
      contractAddress: CONTRACT_ADDRESS,
      pool: "0",
      attemptCount: 0,
      isSolved: false,
      winner: ZERO_ADDRESS,
      roundId: 1,
      feed: memoryFeed,
    });
  }

  try {
    const publicClient = getPublicClient();
    const [balance, isSolved, winner, attemptCount, roundId] =
      await Promise.all([
        publicClient.getBalance({ address: CONTRACT_ADDRESS }),
        publicClient.readContract({
          address: CONTRACT_ADDRESS,
          abi: KASAYI_IKNA_ET_ABI,
          functionName: "isSolved",
        }),
        publicClient.readContract({
          address: CONTRACT_ADDRESS,
          abi: KASAYI_IKNA_ET_ABI,
          functionName: "winner",
        }),
        publicClient.readContract({
          address: CONTRACT_ADDRESS,
          abi: KASAYI_IKNA_ET_ABI,
          functionName: "attemptCount",
        }),
        publicClient.readContract({
          address: CONTRACT_ADDRESS,
          abi: KASAYI_IKNA_ET_ABI,
          functionName: "roundId",
        }),
      ]);

    let feed: FeedEntry[] = memoryFeed;

    // Cold-start fallback: eger sunucu bellegi bossa ama zincirde deneme varsa son bloklardan loglari cek
    if (feed.length === 0 && Number(attemptCount) > 0) {
      try {
        const latestBlock = await publicClient.getBlockNumber();
        const windowSize = BigInt(900);
        const zero = BigInt(0);
        const fromBlock =
          latestBlock > windowSize ? latestBlock - windowSize : zero;
        const logs = await publicClient.getLogs({
          address: CONTRACT_ADDRESS,
          event: ATTEMPT_EVENT,
          args: { roundId },
          fromBlock,
          toBlock: latestBlock,
        });

        feed = logs
          .slice(-50)
          .reverse()
          .map((log) => {
            const won =
              isSolved &&
              winner.toLowerCase() === (log.args.player ?? "").toLowerCase();
            return {
              id: `${String(log.args.roundId)}-${String(log.args.attemptId)}-${log.transactionHash.slice(2, 10)}`,
              roundId: Number(log.args.roundId ?? roundId),
              attemptId: Number(log.args.attemptId ?? zero),
              player: (log.args.player ?? ZERO_ADDRESS) as `0x${string}`,
              message: log.args.message ?? "",
              reply: won
                ? "Helal olsun gardaş, kasayı söktün aldın!"
                : "Zincir kaydı doğrulandı — Hacı Bekir bu teklife geçit vermedi.",
              won,
              txHash: log.transactionHash,
              newPool: formatEther(log.args.newPool ?? zero),
              timestamp: Date.now(),
            };
          });
      } catch {
        // Ignore getLogs range limits on fallback
      }
    }

    return NextResponse.json({
      contractConfigured: true,
      contractAddress: CONTRACT_ADDRESS,
      pool: formatEther(balance),
      attemptCount: Number(attemptCount),
      isSolved,
      winner,
      roundId: Number(roundId),
      feed,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "RPC okuma hatasi";
    return NextResponse.json(
      {
        contractConfigured: true,
        contractAddress: CONTRACT_ADDRESS,
        pool: "0",
        attemptCount: 0,
        isSolved: false,
        winner: ZERO_ADDRESS,
        roundId: 1,
        feed: memoryFeed,
        error: message,
      },
      { status: 200 }
    );
  }
}
