import { SiteHeader } from './components/SiteHeader';
import { HeroTitle } from './components/HeroTitle';
import { LongreadNav } from './components/LongreadNav';
import { TaccuinoSection } from './components/TaccuinoSection';

export function App() {
  return (
    <div className="page">
      <div className="page-shell page-header-wrap">
        <SiteHeader />
      </div>

      <LongreadNav />

      <main className="page-main" id="main-content">
        <HeroTitle />
        <TaccuinoSection />
      </main>
    </div>
  );
}

export default App;
