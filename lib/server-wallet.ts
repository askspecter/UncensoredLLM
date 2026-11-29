// Beeper's server wallet (SERVER_WALLET_KEY): signs bill receipts and anchors their daily roots on Elysium.
// It never holds customer funds.
import { createPublicClient, createWalletClient, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { elysium } from "./chain";

const KEY = process.env.SERVER_WALLET_KEY;
export const serverAccount = KEY && /^0x[0-9a-fA-F]{64}$/.test(KEY) ? privateKeyToAccount(KEY as `0x${string}`) : null;

const transport = http(process.env.ELYSIUM_RPC_URL || undefined);
export const chainClient = createPublicClient({ chain: elysium, transport });
export const walletClient = serverAccount ? createWalletClient({ account: serverAccount, chain: elysium, transport }) : null;
