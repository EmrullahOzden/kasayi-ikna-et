import { createPublicClient, defineChain, http, parseAbi } from "viem";

export const monadTestnet = defineChain({
  id: 10143,
  name: "Monad Testnet",
  nativeCurrency: { name: "MON", symbol: "MON", decimals: 18 },
  rpcUrls: {
    default: {
      http: [process.env.NEXT_PUBLIC_RPC_URL || "https://testnet-rpc.monad.xyz"],
    },
  },
  blockExplorers: {
    default: { name: "Monadscan", url: "https://testnet.monadscan.com" },
  },
});

export const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000" as const;

export const DEPLOYED_CONTRACT_ADDRESS =
  "0x2456821230b2d1071793934502c1afa81f72c44d" as const;

export const CONTRACT_ADDRESS = (process.env.NEXT_PUBLIC_CONTRACT_ADDRESS ||
  DEPLOYED_CONTRACT_ADDRESS) as `0x${string}`;

export const isContractConfigured = () =>
  CONTRACT_ADDRESS.toLowerCase() !== ZERO_ADDRESS &&
  /^0x[a-fA-F0-9]{40}$/.test(CONTRACT_ADDRESS);

export const ATTEMPT_FEE_MON = "0.1";

export const EXPLORER_URL = "https://testnet.monadscan.com";

export const KASAYI_IKNA_ET_ABI = parseAbi([
  "function isSolved() view returns (bool)",
  "function winner() view returns (address)",
  "function attemptCount() view returns (uint256)",
  "function roundId() view returns (uint256)",
  "function submitAttempt(string calldata message) external payable",
  "function releasePrize(address payable _winner, uint256 _winningAttemptId) external",
  "event AttemptSubmitted(uint256 indexed roundId, uint256 indexed attemptId, address indexed player, string message, uint256 newPool)",
  "event PrizeReleased(uint256 indexed roundId, address indexed winner, uint256 amount, uint256 winningAttemptId)",
]);

export function getPublicClient() {
  return createPublicClient({
    chain: monadTestnet,
    transport: http(
      process.env.NEXT_PUBLIC_RPC_URL || "https://testnet-rpc.monad.xyz"
    ),
  });
}

export function shortenAddress(addr: string): string {
  if (!addr || addr.length < 10) return addr;
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}
