import fs from "node:fs";
import path from "node:path";
import solc from "solc";
import {
  createPublicClient,
  createWalletClient,
  defineChain,
  formatEther,
  http,
  parseEther,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";

const monadTestnet = defineChain({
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

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const idx = trimmed.indexOf("=");
    if (idx === -1) continue;
    const key = trimmed.slice(0, idx).trim();
    const val = trimmed.slice(idx + 1).trim();
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

export function compileContract() {
  const contractPath = path.join(process.cwd(), "contracts", "KasayiIknaEt.sol");
  const source = fs.readFileSync(contractPath, "utf8");

  const input = {
    language: "Solidity",
    sources: {
      "contracts/KasayiIknaEt.sol": { content: source },
    },
    settings: {
      optimizer: { enabled: true, runs: 200 },
      evmVersion: "paris",
      outputSelection: {
        "*": {
          "*": ["abi", "evm.bytecode.object", "metadata"],
        },
      },
    },
  };

  const output = JSON.parse(solc.compile(JSON.stringify(input)));
  if (output.errors) {
    const fatal = output.errors.filter((e) => e.severity === "error");
    if (fatal.length > 0) {
      throw new Error(fatal.map((e) => e.formattedMessage).join("\n"));
    }
  }

  const artifact =
    output.contracts["contracts/KasayiIknaEt.sol"]["KasayiIknaEt"];
  return {
    abi: artifact.abi,
    bytecode: `0x${artifact.evm.bytecode.object}`,
    metadata: artifact.metadata,
    source,
    standardJsonInput: input,
  };
}

async function verifyOnSourcify(address, metadata, source) {
  const endpoints = [
    "https://sourcify-api-monad.blockvision.org",
    "https://sourcify.dev/server",
  ];

  for (const base of endpoints) {
    try {
      const res = await fetch(`${base}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          address,
          chain: "10143",
          files: {
            "metadata.json": metadata,
            "contracts/KasayiIknaEt.sol": source,
          },
        }),
      });
      const text = await res.text();
      console.log(`[Verify ${base}] HTTP ${res.status}: ${text.slice(0, 200)}`);
      if (res.ok) return true;
    } catch (err) {
      console.log(`[Verify ${base}] Skipped: ${err.message}`);
    }
  }
  return false;
}

async function main() {
  loadEnvLocal();

  const { abi, bytecode, metadata, source } = compileContract();
  console.log(
    `✓ Compiled KasayiIknaEt.sol (solc ${solc.version()}, bytecode ${(bytecode.length - 2) / 2} bytes)`
  );

  if (process.argv.includes("--compile-only")) {
    return;
  }

  const rawKey = process.env.AI_AGENT_PRIVATE_KEY?.trim();
  if (!rawKey) {
    throw new Error("AI_AGENT_PRIVATE_KEY is missing in .env.local");
  }
  const pk = rawKey.startsWith("0x") ? rawKey : `0x${rawKey}`;
  const account = privateKeyToAccount(pk);

  const rpcUrl =
    process.env.NEXT_PUBLIC_RPC_URL || "https://testnet-rpc.monad.xyz";
  const publicClient = createPublicClient({
    chain: monadTestnet,
    transport: http(rpcUrl),
  });
  const walletClient = createWalletClient({
    account,
    chain: monadTestnet,
    transport: http(rpcUrl),
  });

  const balance = await publicClient.getBalance({ address: account.address });
  console.log(`Deployer / AI Agent: ${account.address}`);
  console.log(`Current balance:     ${formatEther(balance)} MON`);

  const initialPool = parseEther(process.env.INITIAL_POOL_MON || "1");
  if (balance < initialPool + parseEther("0.2")) {
    throw new Error(
      `Insufficient MON on ${account.address}. Need at least ${formatEther(initialPool + parseEther("0.2"))} MON (have ${formatEther(balance)} MON).`
    );
  }

  console.log(
    `Deploying KasayiIknaEt with ${formatEther(initialPool)} MON initial prize pool...`
  );
  const hash = await walletClient.deployContract({
    abi,
    bytecode,
    args: [account.address],
    value: initialPool,
  });
  console.log(`Deploy tx hash: ${hash}`);

  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  if (!receipt.contractAddress) {
    throw new Error("Contract deployment failed: no contractAddress in receipt");
  }

  console.log(`✓ Deployed at: ${receipt.contractAddress}`);
  console.log(
    `Explorer:      https://testnet.monadscan.com/address/${receipt.contractAddress}`
  );

  // Update .env.local with deployed address
  const envPath = path.join(process.cwd(), ".env.local");
  if (fs.existsSync(envPath)) {
    let content = fs.readFileSync(envPath, "utf8");
    if (content.includes("NEXT_PUBLIC_CONTRACT_ADDRESS=")) {
      content = content.replace(
        /NEXT_PUBLIC_CONTRACT_ADDRESS=.*/,
        `NEXT_PUBLIC_CONTRACT_ADDRESS=${receipt.contractAddress}`
      );
    } else {
      content = `NEXT_PUBLIC_CONTRACT_ADDRESS=${receipt.contractAddress}\n${content}`;
    }
    fs.writeFileSync(envPath, content, "utf8");
    console.log("✓ Updated NEXT_PUBLIC_CONTRACT_ADDRESS in .env.local");
  }

  await verifyOnSourcify(receipt.contractAddress, metadata, source);
}

main().catch((err) => {
  console.error("Deploy error:", err.message || err);
  process.exit(1);
});
