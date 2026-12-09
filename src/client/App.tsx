import { useEffect } from "react";
import { dismissIdle } from "./activity";
import { AvatarScreen } from "./components/AvatarScreen";
import { checkProgress } from "./progress";
import { Break, Done } from "./components/Break";
import { ConfirmDialog } from "./components/Confirm";
import { PasswordDialog } from "./components/PasswordDialog";
import { History } from "./components/History";
import { Learn } from "./components/Learn";
import { ThemeSwitch } from "./components/ThemeSwitch";
import { Header } from "./components/Header";
import { Loading } from "./components/Html";
import { Login } from "./components/Login";
import { Mistakes } from "./components/Mistakes";
import { Notes } from "./components/Notes";
import { Onboard } from "./components/Onboard";
import { Parent } from "./components/Parent";
import { Session } from "./components/Session";
import { Skills } from "./components/Skills";
import { Today } from "./components/Today";
import { DuelView } from "./components/Duel";
import { GamesPage } from "./components/chess/FamilyGames";
import { S, toastSig, useRender } from "./store";

function Toasts() {
  toastSig.use();
  return <>{S.toasts.map((t) => <div key={t.id} className="toast" role="status">{t.msg}</div>)}</>;
}

function IdleOverlay() {
  return (
    <div className="overlay" id="idleOv"><div className="card"><h2>Still there?</h2><p className="muted">The timer paused because nothing happened for 3 minutes.</p>
      <button className="btn primary" type="button" onClick={dismissIdle}>I'm here</button></div></div>
  );
}

function Body() {
  switch (S.view) {
    case "loading": return <main><Loading><p>Opening the lab…</p></Loading></main>;
    case "login": return <Login />;
    case "onboard": return <Onboard />;
    case "today": return <Today />;
    case "session": return <Session />;
    case "break": return <Break />;
    case "done": return <Done />;
    case "skills": return <Skills />;
    case "mistakes": return <Mistakes />;
    case "notes": return <Notes />;
    case "parent": return <Parent />;
    case "history": return <History />;
    case "learn": return <Learn />;
    case "duel": return <DuelView />;
    case "games": return <GamesPage />;
    case "avatar": return <AvatarScreen />;
  }
}

export function App() {
  useRender();
  // New medals and avatar unlocks are celebrated once, whatever screen earned them.
  useEffect(() => { checkProgress(); });
  const bare = S.view === "onboard" || S.view === "loading" || S.view === "login";
  return (
    <>
      {bare ? <div className="corner-theme"><ThemeSwitch compact /></div> : S.profile ? <Header /> : null}
      <Body key={S.view} />
      {S.idle ? <IdleOverlay /> : null}
      <ConfirmDialog />
      <PasswordDialog />
      <Toasts />
    </>
  );
}
