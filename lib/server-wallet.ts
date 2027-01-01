// Beeper's server wallet (SERVER_WALLET_KEY): signs bill receipts and anchors their daily roots on X Layer.
// It never holds customer funds.
import { createPublicClient, createWalletClient, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { xlayer } from "./chain";

const KEY = process.env.SERVER_WALLET_KEY;
export const serverAccount = KEY && /^0x[0-9a-fA-F]{64}$/.test(KEY) ? privateKeyToAccount(KEY as `0x${string}`) : null;

const transport = http(process.env.XLAYER_RPC_URL || undefined);
export const chainClient = createPublicClient({ chain: xlayer, transport });
export const walletClient = serverAccount ? createWalletClient({ account: serverAccount, chain: xlayer, transport }) : null;
