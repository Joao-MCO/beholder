import { useEffect, useState, type FormEvent } from 'react';
import { api, ApiError, SESSION_EXPIRED_EVENT } from './api';
import logo from './assets/sharkdev-logo.svg';
import { Workspace } from './Workspace';

export function App() {
    const [isLogged, setIsLogged] = useState<boolean>();
    const [error, setError] = useState('');

    useEffect(() => {
        const expire = () => setIsLogged(false);
        window.addEventListener(SESSION_EXPIRED_EVENT, expire);
        api('session').then(
            () => setIsLogged(true),
            (failure) => {
                setIsLogged(false);
                if (!(failure instanceof ApiError && failure.status === 401)) setError(failure.message);
            },
        );
        return () => window.removeEventListener(SESSION_EXPIRED_EVENT, expire);
    }, []);

    async function login(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const password = new FormData(event.currentTarget).get('password');
        try {
            await api('session', { method: 'POST', body: { password } });
            setError('');
            setIsLogged(true);
        } catch (failure) {
            setError((failure as Error).message);
        }
    }

    async function logout() {
        await api('session', { method: 'DELETE' }).catch(() => {});
        setIsLogged(false);
    }

    if (isLogged === undefined) return <p className="center">Carregando…</p>;
    if (isLogged) return <Workspace onLogout={logout} />;
    return (
        <div className="login-screen">
            <form className="login" onSubmit={login}>
                <img src={logo} alt="Shark Dev" />
                <h1>Beholder</h1>
                <label>
                    Senha
                    <input type="password" name="password" autoComplete="current-password" required autoFocus />
                </label>
                <button type="submit">Entrar</button>
                {error && <p role="alert">{error}</p>}
            </form>
        </div>
    );
}
