import React, { useState } from 'react';
import { ExternalLink, Wallet, X } from 'lucide-react';
import { useDAppKit, useWalletConnection, useWallets } from '@mysten/dapp-kit-react';
import { SuiDropletIcon } from '../common/LofiArtwork';
import { soundFx } from '../../utils/audio';

interface SuiWalletPickerModalProps {
  open: boolean;
  onClose: () => void;
  onConnected: (address: string) => void;
}

export function SuiWalletPickerModal({ open, onClose, onConnected }: SuiWalletPickerModalProps) {
  const wallets = useWallets();
  const kit = useDAppKit();
  const connection = useWalletConnection();
  const [connectingName, setConnectingName] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;

  const handleConnect = async (walletIndex: number) => {
    const wallet = wallets[walletIndex];
    if (!wallet) return;
    soundFx.click();
    setConnectingName(wallet.name);
    setErrorMsg(null);
    try {
      const res = await kit.connectWallet({ wallet });
      const addr = res.accounts?.[0]?.address || connection.account?.address;
      if (addr) {
        onConnected(addr);
        onClose();
      } else {
        setErrorMsg('Wallet authorized, but no Sui account address was returned.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Wallet connection was rejected or failed.');
    } finally {
      setConnectingName(null);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="navy-panel rounded-2xl max-w-sm w-full max-h-[90vh] overflow-y-auto p-5 flex flex-col gap-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <SuiDropletIcon className="w-5 h-6" />
            <h2 className="font-display font-bold text-xl text-white">CONNECT SUI WALLET</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close wallet picker"
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {wallets.length === 0 ? (
          <div className="rounded-xl bg-[#071326] border border-sky-400/35 p-4 text-center flex flex-col gap-2">
            <Wallet className="w-8 h-8 text-sky-300 mx-auto" />
            <div className="text-sm font-extrabold text-white">No Sui Browser Wallet Detected</div>
            <p className="text-xs text-sky-200/80 leading-relaxed">
              Install a Wallet Standard Sui extension (such as Slush, Suiet, or Nightly) in this browser, or enter immediately using <span className="text-amber-300 font-bold">Play as Guest</span>.
            </p>
            <div className="text-[11px] font-mono-num text-cyan-300 flex items-center justify-center gap-1 pt-1">
              <ExternalLink className="w-3 h-3" />
              slush.app / suiet.app
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {wallets.map((wallet, idx) => (
              <button
                key={wallet.name}
                type="button"
                disabled={connectingName !== null}
                onClick={() => handleConnect(idx)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#071326] hover:bg-[#0d2244] border border-sky-400/45 flex items-center justify-between text-left transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  {wallet.icon ? (
                    <img src={wallet.icon} alt="" className="w-6 h-6 rounded-md" />
                  ) : (
                    <Wallet className="w-5 h-5 text-cyan-300" />
                  )}
                  <span className="font-extrabold text-sm text-white">{wallet.name}</span>
                </div>
                <span className="text-[11px] font-bold text-cyan-300">
                  {connectingName === wallet.name ? 'Connecting...' : 'Connect'}
                </span>
              </button>
            ))}
          </div>
        )}

        {errorMsg && (
          <div className="rounded-xl bg-rose-500/15 border border-rose-400/45 px-3 py-2 text-xs font-semibold text-rose-100">
            {errorMsg}
          </div>
        )}
      </div>
    </div>
  );
}
