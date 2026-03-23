import { useEffect, useState, useRef } from 'react';
import { getTally, castVote, awaitTxResult, CONTRACT_ID, fetchLatestLedger, fetchContractEvents } from './StellarIntegration';
import { StellarWalletsKit } from '@creit.tech/stellar-wallets-kit';
import { Wallet, LogOut, CheckCircle, XCircle, Loader2 } from 'lucide-react';
import './index.css';

interface Toast {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
  hash?: string;
}

const POLL_OPTIONS = [
  { id: 1, title: 'Rust (Soroban)', desc: 'Smart contracts written in safe Rust' },
  { id: 2, title: 'Solidity', desc: 'The EVM standard' },
  { id: 3, title: 'Move', desc: 'Resource-oriented smart contracts' }
];

function App() {
  const [tally, setTally] = useState<Record<number, number>>({ 1: 0, 2: 0, 3: 0 });
  const [pubKey, setPubKey] = useState('');
  const [isVoting, setIsVoting] = useState<number | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [totalVotes, setTotalVotes] = useState(0);

  const pollingRef = useRef<boolean>(false);
  const lastLedgerRef = useRef<number>(0);

  useEffect(() => {
    let active = true;
    const loadInitialData = async () => {
      try {
        const initTally = await getTally();
        if (active) updateTallyState(initTally);
      } catch (err) {
        console.error("Failed to fetch initial tally", err);
      }
    };
    loadInitialData();
    return () => { active = false; };
  }, []);

  // Set up real-time sync using long polling via getEvents
  useEffect(() => {
    let pollTimer: any;

    const startPolling = async () => {
      try {
        if (lastLedgerRef.current === 0) {
          lastLedgerRef.current = await fetchLatestLedger();
        }

        poller();
      } catch (e) {
        console.error("Polling setup error", e);
      }
    }

    const poller = async () => {
      if (!pollingRef.current) return;
      try {
        const events = await fetchContractEvents(lastLedgerRef.current);
        if (events && events.length > 0) {
          let updated = false;
          for (const ev of events) {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            if (ev.type === "contract" && (ev.contractId as any)?.contractId() === CONTRACT_ID) {
              updated = true;
            }
          }
          if (updated) {
            const newTally = await getTally();
            updateTallyState(newTally);
          }
          // increment ledger
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const maxLedger = Math.max(...events.map((e: any) => parseInt(e.ledger || '0')));
          if (maxLedger >= lastLedgerRef.current) {
            lastLedgerRef.current = maxLedger + 1;
          }
        }
      } catch (err) {
        console.error("Error polling events", err);
      }
      pollTimer = setTimeout(poller, 3000);
    };

    pollingRef.current = true;
    startPolling();

    return () => {
      pollingRef.current = false;
      clearTimeout(pollTimer);
    };
  }, []);

  const updateTallyState = (data: Record<number, number>) => {
    setTally(prev => ({ ...prev, ...data }));
    setTotalVotes(Object.values(data).reduce((acc, v) => acc + v, 0));
  };

  const addToast = (type: 'success' | 'error' | 'info', message: string, hash?: string) => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts(prev => [...prev, { id, type, message, hash }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 8000);
  };

  const connectWallet = async () => {
    try {
      const { address } = await StellarWalletsKit.authModal();
      setPubKey(address);
      addToast('success', 'Wallet Connected');
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (error: any) {
      console.error(error);
      // Handle error 1: Wallet not found / installed
      if ((error.message && error.message.toLowerCase().includes('install')) || (error.message && error.message.toLowerCase().includes('not found'))) {
        addToast('error', 'Freighter Wallet not found. Please install the extension.');
      } else {
        addToast('error', 'Failed to connect wallet');
      }
    }
  };

  const disconnectWallet = async () => {
    try {
      await StellarWalletsKit.disconnect();
    } catch (e) { /* ignore */ }
    setPubKey('');
    addToast('info', 'Wallet Disconnected');
  };

  const handleVote = async (optionId: number) => {
    if (!pubKey) return;
    setIsVoting(optionId);
    let currentHash = "";
    try {
      // Send transaction
      const { hash } = await castVote(pubKey, optionId);
      currentHash = hash;
      addToast('info', 'Transaction Submitted. Waiting for confirmation...', hash);

      // Wait for testnet confirmation
      const finalStatus = await awaitTxResult(hash);

      if (finalStatus === "SUCCESS") {
        addToast('success', 'Vote cast successfully!', hash);
        // Immediately refresh tally
        const newTally = await getTally();
        updateTallyState(newTally);
      } else {
        addToast('error', 'Transaction Failed on network', hash);
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (error: any) {
      console.error(error);
      const errStr = String(error);
      // Handle error 2: User rejected request
      if (errStr.toLowerCase().includes('reject')) {
        addToast('error', 'User rejected the transaction');
      }
      // Handle error 3: Smart contract trap (Already voted) or insufficient balance
      else if (errStr.toLowerCase().includes('already voted') || errStr.toLowerCase().includes('unreachablecodereached')) {
        addToast('error', 'You have already voted in this poll. Each account can only vote once.');
      }
      else if (errStr.toLowerCase().includes('insufficient')) {
        addToast('error', 'Insufficient balance to cover fees.');
      }
      else {
        addToast('error', `Error: ${error.message || 'Unknown error occurred'}`, currentHash);
      }
    } finally {
      setIsVoting(null);
    }
  };

  const displayPubKey = pubKey ? `${pubKey.slice(0, 6)}...${pubKey.slice(-4)}` : '';

  return (
    <div className="container">
      <header>
        <div className="logo">
          <span>⚡️</span> LivePoll <span>Soroban</span>
        </div>
        <div>
          {!pubKey ? (
            <button className="btn btn-primary" onClick={connectWallet}>
              <Wallet size={18} /> Connect Wallet
            </button>
          ) : (
            <button className="btn" onClick={disconnectWallet}>
              <LogOut size={18} /> {displayPubKey}
            </button>
          )}
        </div>
      </header>

      <main>
        <div className="glass-panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <h1 className="title">Which Smart Contract Lang do you prefer?</h1>
              <p className="subtitle">Cast your vote on the Stellar Testnet</p>
            </div>
            <div className="real-time-badge">
              <div className="pulse"></div> Live Sync
            </div>
          </div>

          <div className="poll-options">
            {POLL_OPTIONS.map((opt) => {
              const votes = tally[opt.id] || 0;
              const percentage = totalVotes === 0 ? 0 : Math.round((votes / totalVotes) * 100);
              const isLoading = isVoting === opt.id;

              return (
                <div key={opt.id} className="poll-option-card">
                  <div className="option-info" style={{ flex: 1 }}>
                    <h3>{opt.title}</h3>
                    <p>{opt.desc}</p>
                    <div className="progress-bar-container">
                      <div className="progress-bar" style={{ width: `${percentage}%` }}></div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '2rem', paddingLeft: '2rem' }}>
                    <div className="vote-tally">
                      {votes}
                      <span>{percentage}%</span>
                    </div>
                    <button
                      className={`btn ${!isLoading && 'btn-primary'}`}
                      disabled={!pubKey || isVoting !== null}
                      onClick={() => handleVote(opt.id)}
                    >
                      {isLoading ? <Loader2 size={18} className="animate-spin" /> : 'Vote'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </main>

      <div className="toasts">
        {toasts.map(t => (
          <div key={t.id} className={`toast ${t.type}`}>
            {t.type === 'success' && <CheckCircle size={20} />}
            {t.type === 'error' && <XCircle size={20} />}
            {t.type === 'info' && <Loader2 size={20} className={t.message.includes('Waiting') ? 'animate-spin' : ''} />}
            <div>
              <div>{t.message}</div>
              {t.hash && (
                <div className="tx-hash">
                  <a href={`https://stellar.expert/explorer/testnet/tx/${t.hash}`} target="_blank" rel="noreferrer" style={{ color: 'inherit' }}>
                    {t.hash.slice(0, 15)}...
                  </a>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default App;
