import { BrowserRouter, Routes, Route } from "react-router-dom";
import EntryPage from "./pages/EntryPage.jsx";
import Login from "./pages/LoginPage.jsx";
import Signup from "./pages/SignupPage.jsx";
import Secondsignup from "./pages/secondsignup.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import ForgotPassword from "./pages/Forgotpassword.jsx";
import Lessons from "./pages/sidebarpages/Lessons.jsx";
import Saved from "./pages/sidebarpages/Saved.jsx";
import Mistakes from "./pages/sidebarpages/Mistakes.jsx";
import Projects from "./pages/sidebarpages/Projects.jsx";
import Notes from "./pages/sidebarpages/Notes.jsx";
import Resources from "./pages/sidebarpages/Resources.jsx";
import Community from "./pages/sidebarpages/Community.jsx";
import Articles from "./pages/sidebarpages/Articles.jsx";
import Achievements from "./pages/sidebarpages/Achievements.jsx";
import Certificates from "./pages/sidebarpages/Certificates.jsx";
import Settings from "./pages/sidebarpages/Settings.jsx";
import Help from "./pages/sidebarpages/Help.jsx";
import LessonPage from "./pages/LessonPage.jsx";
import ProjectPage from "./pages/ProjectPage.jsx";
import CapstonePage from "./pages/CapstonePage.jsx";
import FinalExamPage from "./pages/FinalExamPage.jsx";
import Verify from "./pages/sidebarpages/Verify.jsx"
import Careers from "./pages/sidebarpages/Careers.jsx";
import Profile from "./pages/sidebarpages/Profile.jsx";
import Messages from "./pages/sidebarpages/Messages.jsx";
import Feed from "./pages/sidebarpages/Feed.jsx";
import Simulator from "./pages/sidebarpages/Simulator.jsx";
import DictionaryModal from "./pages/Dictionary.jsx";
import DailyChallengesModal from "./pages/DailyChallenges.jsx";
import DevBot from "./pages/devbot/DevBot.jsx";
import OnboardingGate from "./pages/OnboardingGate.jsx";
import BreakReminder from "./pages/breaks/BreakReminder.jsx";
import StudyTimer from "./StudyTimer.jsx";
import Shop from "./pages/sidebarpages/Shop.jsx";
import "./shop/cosmetics.js";
import StreakPop from "./motion/StreakPop.jsx";
import DesktopBack from "./DesktopBack.jsx";
import VisitTracker from "./VisitTracker.jsx";
export default function App() {
  return (
    <BrowserRouter>
      <OnboardingGate>
      <Routes>
        <Route path="/" element={<EntryPage />} />
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/secondsignup" element={<Secondsignup />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="forgot-password" element={<ForgotPassword />} />
        <Route path="/lessons" element={<Lessons />} />
        <Route path="/saved" element={<Saved />} />
        <Route path="/mistakes" element={<Mistakes />} />
        <Route path="/projects" element={<Projects />} />
        <Route path="/resources" element={<Resources />} />
        <Route path="/community" element={<Community />} />
        <Route path="/articles" element={<Articles />} />
        <Route path="/explore" element={<Articles />} />
        <Route path="/articles/new" element={<Articles />} />
        <Route path="/articles/:id" element={<Articles />} />
        <Route path="/articles/:id/edit" element={<Articles />} />
        <Route path="/a/:id" element={<Articles />} />
        <Route path="/notes" element={<Notes />} />
        <Route path="/achievements" element={<Achievements />} />
        <Route path="/certificates" element={<Certificates />} />
        <Route path="/shop" element={<Shop />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/help" element={<Help />} />
        <Route path="/lessons/lesson/:id" element={<LessonPage />} />
        <Route path="/lessons/lesson/:id/:part" element={<LessonPage />} />
        <Route path="/project/:lessonId" element={<ProjectPage />} />
        <Route path="/capstone/:id" element={<CapstonePage />} />
        <Route path="/exam/:id" element={<FinalExamPage />} />
        <Route path="/verify" element={<Verify />} />
        <Route path="/verify/:code" element={<Verify />} />
        <Route path="/careers" element={<Careers />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/u/:username" element={<Profile />} />
        <Route path="/messages" element={<Messages />} />
        <Route path="/feed" element={<Feed />} />
        <Route path="/simulator" element={<Simulator />} />
      </Routes>
      </OnboardingGate>
      <DictionaryModal />
      <DailyChallengesModal />
      <DevBot />
      <BreakReminder />
      <StudyTimer />
      <StreakPop />
      <DesktopBack />
      <VisitTracker />
    </BrowserRouter>
  );
}
