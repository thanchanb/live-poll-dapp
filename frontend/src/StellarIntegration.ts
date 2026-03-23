import { rpc, TransactionBuilder, Networks, xdr, scValToNative, nativeToScVal, Contract, Account } from '@stellar/stellar-sdk';
import { StellarWalletsKit } from '@creit.tech/stellar-wallets-kit';
import { Networks as KitNetworks } from '@creit.tech/stellar-wallets-kit';
import { FreighterModule } from '@creit.tech/stellar-wallets-kit/modules/freighter';
import { AlbedoModule } from '@creit.tech/stellar-wallets-kit/modules/albedo';
import { xBullModule } from '@creit.tech/stellar-wallets-kit/modules/xbull';
import { LobstrModule } from '@creit.tech/stellar-wallets-kit/modules/lobstr';

export const CONTRACT_ID = 'CBYOJFDJL6VTUDDRDK33FOF2PX5SJUO27EAA4OK5JPQIVWAIQG36RIXE';
export const NETWORK = Networks.TESTNET;
export const RPC_URL = 'https://soroban-testnet.stellar.org/';
export const HORIZON_URL = 'https://horizon-testnet.stellar.org';

StellarWalletsKit.init({
    network: KitNetworks.TESTNET,
    modules: [
        new FreighterModule(),
        new AlbedoModule(),
        new xBullModule(),
        new LobstrModule()
    ],
});

export const sorobanServer = new rpc.Server(RPC_URL);

export async function fetchLatestLedger(): Promise<number> {
    const res = await sorobanServer.getLatestLedger();
    return res.sequence;
}

export async function fetchContractEvents(startLedger: number) {
    try {
        const response = await sorobanServer.getEvents({
            startLedger,
            filters: [
                {
                    type: "contract",
                    contractIds: [CONTRACT_ID],
                    topics: [[xdr.ScVal.scvSymbol("VOTE").toXDR("base64")]]
                }
            ],
            limit: 100
        });
        return response.events;
    } catch (err) {
        // Polling error ignored natively
        return [];
    }
}

export async function getTally(): Promise<Record<number, number>> {
    const contract = new Contract(CONTRACT_ID);
    const dummyAccount = new Account('GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF', '0');
    const txInit = new TransactionBuilder(dummyAccount, { fee: '100', networkPassphrase: NETWORK })
        .addOperation(contract.call('get_tally'))
        .setTimeout(30)
        .build();

    const response = await sorobanServer.simulateTransaction(txInit);

    if (rpc.Api.isSimulationError(response)) {
        throw new Error(response.error);
    }
    if (rpc.Api.isSimulationSuccess(response) && response.result) {
        const val = response.result.retval;
        const nativeVal = scValToNative(val);
        const tally: Record<number, number> = {};

        if (nativeVal instanceof Map) {
            nativeVal.forEach((value, key) => {
                tally[Number(key)] = Number(value);
            });
        } else if (Array.isArray(nativeVal)) {
            nativeVal.forEach((entry: any) => {
                const k = entry.key !== undefined ? entry.key : entry[0];
                const v = entry.val !== undefined ? entry.val : (entry.value !== undefined ? entry.value : entry[1]);
                if (k !== undefined && v !== undefined) {
                    tally[Number(k)] = Number(v);
                }
            });
        } else if (typeof nativeVal === 'object' && nativeVal !== null) {
            Object.entries(nativeVal).forEach(([key, value]) => {
                tally[Number(key)] = Number(value);
            });
        }
        return tally;
    }
    return {};
}

export async function castVote(publicKey: string, option: number) {
    const account = await sorobanServer.getAccount(publicKey);
    const contract = new Contract(CONTRACT_ID);

    const txInit = new TransactionBuilder(account, { fee: '1000', networkPassphrase: NETWORK })
        .addOperation(contract.call('vote', nativeToScVal(publicKey, { type: 'address' }), nativeToScVal(option, { type: 'u32' })))
        .setTimeout(30)
        .build();

    const simReq = await sorobanServer.simulateTransaction(txInit);
    if (!rpc.Api.isSimulationSuccess(simReq)) {
        if (rpc.Api.isSimulationError(simReq)) {
            throw new Error(`Simulation failed: ${simReq.error}`);
        }
        throw new Error("Simulation failed, possible error or duplicate vote (Already voted).");
    }

    const assembledTx = rpc.assembleTransaction(txInit, simReq).build();

    const { signedTxXdr } = await StellarWalletsKit.signTransaction(assembledTx.toXDR());
    const signedTx = TransactionBuilder.fromXDR(signedTxXdr, NETWORK);

    const sendResponse = await sorobanServer.sendTransaction(signedTx);
    if (sendResponse.status === "ERROR") {
        throw new Error(`Tx Error: ${JSON.stringify(sendResponse.errorResult)}`);
    }

    return {
        hash: sendResponse.hash,
        status: sendResponse.status
    };
}

export async function awaitTxResult(hash: string) {
    let status;
    let limit = 45;
    while (limit > 0) {
        const txResp = await sorobanServer.getTransaction(hash);
        status = txResp.status;
        if (status === 'SUCCESS' || status === 'FAILED') {
            return status;
        }
        await new Promise(resolve => setTimeout(resolve, 2000));
        limit--;
    }
    throw new Error('Transaction pending timeout');
}
