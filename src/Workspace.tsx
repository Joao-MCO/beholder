import { useCallback, useEffect, useState } from 'react';
import type { Bot } from '../shared/types';
import { api } from './api';
import logo from './assets/sharkdev-logo.svg';
import { topLevelBots } from './botList';
import { BotManager } from './BotManager';
import { Monitor } from './Monitor';
import { RouterTracing } from './RouterTracing';
import { TracingControl } from './TracingControl';

const STORED_BOT = 'beholder.bot';

export function Workspace({ onLogout }: { onLogout: () => void }) {
    const [bots, setBots] = useState<Bot[]>();
    const [selectedId, setSelectedId] = useState(() => localStorage.getItem(STORED_BOT) ?? '');
    const [isManaging, setIsManaging] = useState(false);
    const [error, setError] = useState('');

    const loadBots = useCallback(
        () => api<Bot[]>('bots').then(setBots, (failure) => setError(failure.message)),
        [],
    );

    useEffect(() => {
        void loadBots();
    }, [loadBots]);

    const listed = topLevelBots(bots ?? []);
    const selected = listed.find((bot) => bot.botId === selectedId) ?? listed[0];

    const subBots = bots?.filter((bot) => bot.routerId === selected?.botId) ?? [];
    const isRouter = subBots.length > 0;

    function select(botId: string) {
        localStorage.setItem(STORED_BOT, botId);
        setSelectedId(botId);
    }

    return (
        <main>
            <header className="topbar">
                <div className="brand">
                    <img src={logo} alt="Shark Dev" />
                    <h1>Beholder</h1>
                </div>
                {selected && (
                    <label className="bot-select">
                        Bot
                        <select value={selected.botId} onChange={(event) => select(event.target.value)}>
                            {listed.map((bot) => (
                                <option key={bot.botId} value={bot.botId}>
                                    {bot.name}
                                </option>
                            ))}
                        </select>
                    </label>
                )}
                <button onClick={() => setIsManaging(true)}>Gerenciar bots</button>
                <button onClick={onLogout}>Sair</button>
            </header>

            {error && <p role="alert">{error}</p>}
            {bots?.length === 0 && <p className="center">Cadastre um bot em “Gerenciar bots” para começar.</p>}
            {selected && (
                <div key={`${selected.botId}:${subBots.map((bot) => bot.botId).join()}`}>
                    <TracingControl botId={selected.botId} isRouter={isRouter} />
                    {isRouter && <RouterTracing routerId={selected.botId} subBots={subBots} />}
                    <Monitor botId={selected.botId} subBots={subBots} />
                </div>
            )}

            {isManaging && <BotManager bots={bots ?? []} onChange={loadBots} onClose={() => setIsManaging(false)} />}
        </main>
    );
}
