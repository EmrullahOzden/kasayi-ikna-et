import fs from "node:fs";
import path from "node:path";
import solc from "solc";
import {
  createPublicClient,
  createWalletClient,
  defineChain,
  encodeAbiParameters,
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

  const standardJsonInput = {
    language: "Solidity",
    sources: {
      "contracts/KasayiIknaEt.sol": { content: source },
    },
    settings: {
      optimizer: { enabled: true, runs: 200 },
      evmVersion: "paris",
      metadata: { bytecodeHash: "ipfs" },
      outputSelection: {
        "*": {
          "*": ["abi", "evm.bytecode.object", "metadata"],
        },
      },
    },
  };

  const output = JSON.parse(solc.compile(JSON.stringify(standardJsonInput)));
  if (output.errors) {
    const fatal = output.errors.filter((e) => e.severity === "error");
    if (fatal.length > 0) {
      throw new Error(fatal.map((e) => e.formattedMessage).join("\n"));
    }
  }

  const artifact =
    output.contracts["contracts/KasayiIknaEt.sol"]["KasayiIknaEt"];
  const rawVersion = solc.version(); // e.g. 0.8.24+commit.e11b9ed9.Emscripten.clang
  const shortCommit = rawVersion.split(".Emscripten")[0].split(".Linux")[0];
  const compilerVersion = shortCommit.startsWith("v")
    ? shortCommit
    : `v${shortCommit}`;

  return {
    abi: artifact.abi,
    bytecode: `0x${artifact.evm.bytecode.object}`,
    metadataString: artifact.metadata,
    foundryMetadata: JSON.parse(artifact.metadata),
    compilerVersion,
    source,
    standardJsonInput,
  };
}

async function verifyAllExplorers({
  contractAddress,
  compilerVersion,
  standardJsonInput,
  foundryMetadata,
  metadataString,
  source,
  agentAddress,
}) {
  const encodedArgs = encodeAbiParameters(
    [{ type: "address" }],
    [agentAddress]
  ).slice(2);

  try {
    const res = await fetch("https://agents.devnads.com/v1/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chainId: 10143,
        contractAddress,
        contractName: "contracts/KasayiIknaEt.sol:KasayiIknaEt",
        compilerVersion,
        standardJsonInput,
        foundryMetadata,
        constructorArgs: encodedArgs,
      }),
    });
    const text = await res.text();
    console.log(`[Verify agents.devnads.com] HTTP ${res.status}: ${text}`);
    if (res.ok) return true;
  } catch (err) {
    console.log(`[Verify agents.devnads.com] Error: ${err.message}`);
  }

  // Fallback Sourcify
  try {
    const res = await fetch("https://sourcify-api-monad.blockvision.org/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        address: contractAddress,
        chain: "10143",
        files: {
          "metadata.json": metadataString,
          "contracts/KasayiIknaEt.sol": source,
        },
      }),
    });
    const text = await res.text();
    console.log(`[Verify Sourcify] HTTP ${res.status}: ${text.slice(0, 250)}`);
    if (res.ok) return true;
  } catch (err) {
    console.log(`[Verify Sourcify] Error: ${err.message}`);
  }

  return false;
}

async function main() {
  loadEnvLocal();

  const compiled = compileContract();
  console.log(
    `✓ Compiled KasayiIknaEt.sol (${compiled.compilerVersion}, bytecode ${(compiled.bytecode.length - 2) / 2} bytes)`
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

  const initialPool = parseEther(process.env.INITIAL_POOL_MON || "0.5");
  if (balance < initialPool + parseEther("0.1")) {
    throw new Error(
      `Insufficient MON on ${account.address}. Need at least ${formatEther(initialPool + parseEther("0.1"))} MON (have ${formatEther(balance)} MON).`
    );
  }

  console.log(
    `Deploying KasayiIknaEt with ${formatEther(initialPool)} MON initial prize pool...`
  );
  const hash = await walletClient.deployContract({
    abi: compiled.abi,
    bytecode: compiled.bytecode,
    args: [account.address],
    value: initialPool,
    gas: 800_000n,
  });
  console.log(`Deploy tx hash: ${hash}`);

  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  if (!receipt.contractAddress) {
    throw new Error("Contract deployment failed: no contractAddress in receipt");
  }

  console.log(`✓ Deployed at: ${receipt.contractAddress}`);
  console.log(
    `Monadscan:     https://testnet.monadscan.com/address/${receipt.contractAddress}`
  );
  console.log(
    `MonadVision:   https://testnet.monadvision.com/address/${receipt.contractAddress}`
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

  // Wait 3s for explorer indexing before verification
  await new Promise((r) => setTimeout(r, 3000));
  await verifyAllExplorers({
    contractAddress: receipt.contractAddress,
    compilerVersion: compiled.compilerVersion,
    standardJsonInput: compiled.standardJsonInput,
    foundryMetadata: compiled.foundryMetadata,
    metadataString: compiled.metadataString,
    source: compiled.source,
    agentAddress: account.address,
  });
}

main().catch((err) => {
  console.error("Deploy error:", err.message || err);
  process.exit(1);
});
