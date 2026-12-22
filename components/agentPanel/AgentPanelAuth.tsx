import React, { useCallback, useEffect, useId, useState } from 'react';
import {
    authErrorMessage, normalizeTotpCode, resolveStage, signIn, signOut, startEnrollment, verifyTotp,
    type AgentPanelAuthClient, type AgentPanelStage, type TotpEnrollment,
} from '../../utils/agentPanel/auth';
import { getAgentPanelClient, resetAgentPanelClient } from '../../utils/agentPanel/client';
import { saveAgentPanelConnection } from '../../utils/agentPanel/connection';
import type { CloudConnection } from '../../utils/cloudConnection';
import { Card, Field } from '../modern/ui';
import AgentPanelShell from './AgentPanelShell';

/** Giriş, TOTP kaydı ve doğrulaması (AP-0.7); şema uyumu ve hazır adımda ekran kabuğu (AP-0.8). */

type Submit<A extends unknown[]> = (...args: A) => Promise<string | null>;

const ErrorText: React.FC<{ id: string; text: string }> = ({ id, text }) =>
    text ? <p id={id} role="alert" className="m-0 text-[14px] m-ink-bad">{text}</p> : null;

const SignInForm: React.FC<{ onSubmit: Submit<[string, string]> }> = ({ onSubmit }) => {
    const id = useId();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!email.trim() || !password) return setError('E-posta ve parolayı girin.');
        setBusy(true);
        setError((await onSubmit(email, password)) ?? '');
        setBusy(false);
    };
    return (
        <Card title="Giriş" labelledBy={`${id}-baslik`} subtitle="Kullanıcı Supabase panosunda oluşturulur; buradan yeni hesap açılmaz.">
            <form className="flex flex-col gap-4 max-w-[28rem]" onSubmit={submit} noValidate>
                <Field label="E-posta" htmlFor={`${id}-eposta`}>
                    <input id={`${id}-eposta`} className="m-input" type="email" autoComplete="username" value={email}
                        onChange={e => { setEmail(e.target.value); setError(''); }} aria-describedby={error ? `${id}-hata` : undefined} />
                </Field>
                <Field label="Parola" htmlFor={`${id}-parola`}>
                    <input id={`${id}-parola`} className="m-input" type="password" autoComplete="current-password" value={password}
                        onChange={e => { setPassword(e.target.value); setError(''); }} aria-describedby={error ? `${id}-hata` : undefined} />
                </Field>
                <ErrorText id={`${id}-hata`} text={error} />
                <div><button type="submit" className="m-btn m-btn-primary" disabled={busy}>{busy ? 'Giriş yapılıyor…' : 'Giriş yap'}</button></div>
            </form>
        </Card>
    );
};

const CodeForm: React.FC<{ onSubmit: Submit<[string]> }> = ({ onSubmit }) => {
    const id = useId();
    const [value, setValue] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        const code = normalizeTotpCode(value);
        if (!code) return setError('Uygulamadaki 6 haneli kodu girin.');
        setBusy(true);
        const failure = await onSubmit(code);
        if (failure) { setError(failure); setValue(''); }
        setBusy(false);
    };
    return (
        <form className="flex flex-wrap items-end gap-3" onSubmit={submit} noValidate>
            <Field label="Doğrulama kodu" htmlFor={`${id}-kod`}>
                <input id={`${id}-kod`} className="m-input w-[10rem] m-tabular tracking-[0.2em]" inputMode="numeric" autoComplete="one-time-code"
                    maxLength={7} value={value} onChange={e => { setValue(e.target.value); setError(''); }}
                    aria-describedby={error ? `${id}-hata` : undefined} />
            </Field>
            <button type="submit" className="m-btn m-btn-primary" disabled={busy}>{busy ? 'Doğrulanıyor…' : 'Doğrula'}</button>
            <div className="basis-full"><ErrorText id={`${id}-hata`} text={error} /></div>
        </form>
    );
};

const EnrollStep: React.FC<{ client: AgentPanelAuthClient; onVerify: Submit<[string, string]> }> = ({ client, onVerify }) => {
    const id = useId();
    const [attempt, setAttempt] = useState(0);
    const [enrollment, setEnrollment] = useState<TotpEnrollment | null>(null);
    const [error, setError] = useState('');
    useEffect(() => {
        let alive = true;
        setError('');
        startEnrollment(client).then(r => { if (alive) setEnrollment(r); }, e => { if (alive) setError(authErrorMessage(e)); });
        return () => { alive = false; };
    }, [client, attempt]);
    return (
        <Card title="İki aşamalı doğrulamayı kurun" labelledBy={`${id}-baslik`} subtitle="İlk giriş: Ajan Paneli verisi yalnız doğrulama koduyla açılır.">
            <ol className="m-0 pl-5 list-decimal space-y-1 text-[15px] m-text-2">
                <li>Doğrulama uygulamasıyla (Google Authenticator, Microsoft Authenticator, 1Password…) QR kodunu okutun.</li>
                <li>Okutamıyorsanız anahtarı uygulamaya elle girin.</li>
                <li>Uygulamanın gösterdiği 6 haneli kodu yazın.</li>
            </ol>
            {enrollment ? (
                <>
                    <div className="flex flex-wrap items-start gap-5">
                        {enrollment.qrCode && <img src={enrollment.qrCode} alt="Doğrulama uygulaması için QR kodu" width={176} height={176} className="rounded-xl bg-white p-2" />}
                        <div className="flex flex-col gap-1 min-w-0">
                            <span className="text-[13px] font-semibold m-text-2">Anahtar</span>
                            <code className="select-all break-all text-[15px] m-text">{enrollment.secret}</code>
                        </div>
                    </div>
                    <CodeForm onSubmit={code => onVerify(enrollment.factorId, code)} />
                </>
            ) : error ? (
                <div className="flex flex-wrap items-center gap-3">
                    <ErrorText id={`${id}-hata`} text={error} />
                    <button type="button" className="m-btn m-btn-gray" onClick={() => setAttempt(n => n + 1)}>Yeniden dene</button>
                </div>
            ) : <p role="status" className="m-0 text-[15px] m-text-3">QR kodu hazırlanıyor…</p>}
        </Card>
    );
};

/** Bağlı proje, çıkış ve bağlantıyı kaldırma; hazır adımda "Kaynaklar ve ayarlar" bölümünde, öteki adımlarda ekranın altında. */
const ConnectionActions: React.FC<{ host: string; signedIn: boolean; onLogout: () => void; onDisconnect: () => void }> = ({ host, signedIn, onLogout, onDisconnect }) => {
    const [confirming, setConfirming] = useState(false);
    return (
        <div className="flex flex-wrap items-center gap-2 text-[14px] m-text-3">
            <span>Bağlı proje: {host}</span>
            {signedIn && <button type="button" className="m-btn m-btn-plain" onClick={onLogout}>Çıkış</button>}
            {confirming ? (
                <>
                    <span className="m-text-2">Bağlantı ve bu cihazdaki oturum silinsin mi?</span>
                    <button type="button" className="m-btn m-btn-danger" onClick={onDisconnect}>Kaldır</button>
                    <button type="button" className="m-btn m-btn-plain" onClick={() => setConfirming(false)}>Vazgeç</button>
                </>
            ) : <button type="button" className="m-btn m-btn-plain" onClick={() => setConfirming(true)}>Bağlantıyı kaldır</button>}
        </div>
    );
};

type State = { status: 'loading' } | { status: 'failed'; message: string } | { status: 'stage'; stage: AgentPanelStage };

const AgentPanelAuth: React.FC<{ connection: CloudConnection }> = ({ connection }) => {
    const client = getAgentPanelClient(() => connection)!;
    const [state, setState] = useState<State>({ status: 'loading' });
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
        let alive = true;
        setState({ status: 'loading' });
        resolveStage(client).then(
            stage => { if (alive) setState({ status: 'stage', stage }); },
            e => { if (alive) setState({ status: 'failed', message: authErrorMessage(e) }); });
        const { data } = client.auth.onAuthStateChange(event => {
            // Oturum başka sekmede ya da sunucuda kapanınca (yenileme reddi) giriş ekranı
            if (event === 'SIGNED_OUT' && alive) setState({ status: 'stage', stage: { kind: 'signedOut' } });
        });
        return () => { alive = false; data.subscription.unsubscribe(); };
    }, [client, attempt]);

    const step = useCallback(async (action: () => Promise<AgentPanelStage>): Promise<string | null> => {
        try {
            setState({ status: 'stage', stage: await action() });
            return null;
        } catch (e) {
            return authErrorMessage(e);
        }
    }, []);
    const logout = async () => {
        await signOut(client);
        resetAgentPanelClient(); // yeni istemci boş oturumla başlar
        setState({ status: 'stage', stage: { kind: 'signedOut' } });
    };
    const disconnect = async () => {
        await signOut(client).catch(() => undefined);
        resetAgentPanelClient();
        saveAgentPanelConnection(null);
    };

    const stage = state.status === 'stage' ? state.stage : null;
    const actions = (signedIn: boolean) =>
        <ConnectionActions host={new URL(connection.url).host} signedIn={signedIn} onLogout={logout} onDisconnect={disconnect} />;
    return (
        <>
            {state.status === 'loading' && <p role="status" className="m-0 text-[15px] m-text-3">Oturum denetleniyor…</p>}
            {state.status === 'failed' && (
                <div role="alert" className="m-surface rounded-2xl p-5 flex flex-wrap items-center gap-3">
                    <span className="flex-1 min-w-[16rem] text-[15px] m-text">{state.message}</span>
                    <button type="button" className="m-btn m-btn-primary" onClick={() => setAttempt(n => n + 1)}>Yeniden dene</button>
                </div>
            )}
            {stage?.kind === 'signedOut' && <SignInForm onSubmit={(email, password) => step(() => signIn(client, email, password))} />}
            {stage?.kind === 'enroll' && <EnrollStep client={client} onVerify={(factorId, code) => step(() => verifyTotp(client, factorId, code))} />}
            {stage?.kind === 'verify' && (
                <Card title="Doğrulama kodu" subtitle="Doğrulama uygulamasındaki 6 haneli kodu girin.">
                    <CodeForm onSubmit={code => step(() => verifyTotp(client, stage.factorId, code))} />
                </Card>
            )}
            {stage?.kind === 'incompatible' && (
                <Card title="Sürümler uyuşmuyor" subtitle="Uyumsuzluk giderilene kadar Ajan Paneli verisi istenmez.">
                    <div role="alert" className="flex flex-wrap items-center gap-3">
                        <span className="flex-1 min-w-[16rem] text-[15px] m-text">{stage.message}</span>
                        <button type="button" className="m-btn m-btn-gray" onClick={() => setAttempt(n => n + 1)}>Yeniden dene</button>
                    </div>
                </Card>
            )}
            {stage?.kind === 'ready'
                ? <AgentPanelShell client={client} workspaceId={stage.workspaceId} email={stage.email} schema={stage.schema} actions={actions(true)} />
                : actions(!!stage && stage.kind !== 'signedOut')}
        </>
    );
};

export default AgentPanelAuth;
