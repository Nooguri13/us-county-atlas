import { useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import AskAI from './pages/AskAI';
import type { Topology } from 'topojson-specification';
import { AtlasContext, prepare, type AtlasCtx, type RawAtlas } from './lib/data';
import Layout, { Logo } from './components/Layout';
import Home from './pages/Home';
import Explore from './pages/Explore';
import Rankings from './pages/Rankings';
import States from './pages/States';
import StatePage from './pages/StatePage';
import CountyPage from './pages/CountyPage';
import Versus from './pages/Versus';
import CompareMulti from './pages/CompareMulti';
import Leaderboard from './pages/Leaderboard';
import CityPage from './pages/CityPage';
import Match from './pages/Match';
import ReportCard from './pages/ReportCard';
import Disasters from './pages/Disasters';
import Present from './pages/Present';
import Game from './pages/Game';
import DataCenter from './pages/DataCenter';
import CaseStudy from './pages/CaseStudy';
import Moving from './pages/Moving';
import MyPlaces from './pages/MyPlaces';
import JaxProperty from './pages/JaxProperty';
import Safety from './pages/Safety';
import Environment from './pages/Environment';
import Jobs from './pages/Jobs';
import AIInsights from './pages/AIInsights';
import About from './pages/About';
import Finder from './pages/Finder';
import Gallery from './pages/Gallery';
import Story from './pages/Story';
import { lazy, Suspense } from 'react';
const View3D = lazy(() => import('./pages/View3D'));
import Trends from './pages/Trends';

export default function App() {
  const [ctx, setCtx] = useState<AtlasCtx | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    Promise.all([fetch(`${import.meta.env.BASE_URL}data/atlas.json`).then((r) => r.json()), fetch(`${import.meta.env.BASE_URL}data/us.topo.json`).then((r) => r.json())])
      .then(([raw, topo]: [RawAtlas, Topology]) => setCtx({ atlas: prepare(raw), topo }))
      .catch((e) => setErr(String(e)));
  }, []);
  if (!ctx)
    return (
      <div className="boot">
        <div className="boot-logo"><Logo /></div>
        <h1>US County Atlas</h1>
        <p>{err ? `Could not load data: ${err}` : 'Loading data for 3,144 counties…'}</p>
        {!err && <div className="spinner" />}
      </div>
    );
  return (
    <AtlasContext.Provider value={ctx}>
      <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="ask" element={<AskAI />} />
            <Route path="explore" element={<Explore />} />
            <Route path="explore/:metric" element={<Explore />} />
            <Route path="rankings" element={<Rankings />} />
            <Route path="states" element={<States />} />
            <Route path="state/:st" element={<StatePage />} />
            <Route path="county/:fips" element={<CountyPage />} />
            <Route path="compare" element={<Versus />} />
            <Route path="compare/multi" element={<CompareMulti />} />
            <Route path="leaderboard" element={<Leaderboard />} />
            <Route path="match" element={<Match />} />
            <Route path="report-card" element={<ReportCard />} />
            <Route path="disasters" element={<Disasters />} />
            <Route path="present" element={<Present />} />
            <Route path="play" element={<Game />} />
            <Route path="data" element={<DataCenter />} />
            <Route path="case-study" element={<CaseStudy />} />
            <Route path="moving" element={<Moving />} />
            <Route path="my" element={<MyPlaces />} />
            <Route path="jacksonville" element={<JaxProperty />} />
            <Route path="city/:geoid" element={<CityPage />} />
            <Route path="safety" element={<Safety />} />
            <Route path="environment" element={<Environment />} />
            <Route path="jobs" element={<Jobs />} />
            <Route path="ai" element={<AIInsights />} />
            <Route path="about" element={<About />} />
            <Route path="finder" element={<Finder />} />
            <Route path="gallery" element={<Gallery />} />
            <Route path="story" element={<Story />} />
            <Route path="trends" element={<Trends />} />
            <Route path="3d" element={<Suspense fallback={<div className="container section">Loading 3D view…</div>}><View3D /></Suspense>} />
            <Route path="*" element={<div className="container section"><h1>Page not found</h1></div>} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AtlasContext.Provider>
  );
}
