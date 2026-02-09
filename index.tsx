
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { GoogleGenAI } from "@google/genai";

// --- Icons ---
const Icons = {
  Moon: ({ className }: { className?: string }) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>
  ),
  Sun: ({ className }: { className?: string }) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>
  ),
  MapPin: ({ className }: { className?: string }) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>
  ),
  Clock: ({ className }: { className?: string }) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
  ),
  Sparkles: ({ className }: { className?: string }) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/><path d="M5 3v4"/><path d="M19 17v4"/><path d="M3 5h4"/><path d="M17 19h4"/></svg>
  )
};

// --- Services ---
const fetchPrayerTimes = async (lat: number, lon: number) => {
  const timestamp = Math.floor(Date.now() / 1000);
  const response = await fetch(`https://api.aladhan.com/v1/timings/${timestamp}?latitude=${lat}&longitude=${lon}&method=3`);
  const json = await response.json();
  if (json.code !== 200) throw new Error("API Error");
  return json.data;
};

const getReverseGeocode = async (lat: number, lon: number) => {
  const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&zoom=10`, {
    headers: { 'User-Agent': 'NoorApp/1.0', 'Accept-Language': 'en' }
  });
  const data = await response.json();
  return {
    city: data.address.city || data.address.town || data.address.village || data.address.state || 'Selected Location',
    country: data.address.country || ''
  };
};

const getCoordsFromCity = async (city: string) => {
  const response = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(city)}&limit=1`, {
    headers: { 'User-Agent': 'NoorApp/1.0' }
  });
  const data = await response.json();
  if (!data.length) throw new Error("City not found");
  return data[0];
};

const getSpiritualInsight = async (prayerName: string) => {
  try {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY || "" });
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `Generate a beautiful, 2-sentence spiritual reflection in English and a 1-sentence poetic Urdu translation about the significance of ${prayerName} prayer. Focus on inner peace and connection with the Divine.`,
    });
    return response.text;
  } catch (e) {
    return "Prayer is the conversation of the soul with Allah. نماز اللہ سے ہم کلام ہونے کا نام ہے۔";
  }
};

// --- Constants ---
const PRAYER_META = [
  { name: 'Fajr', urdu: 'فجر', icon: '🌅' },
  { name: 'Sunrise', urdu: 'طلوع', icon: '☀️' },
  { name: 'Dhuhr', urdu: 'ظہر', icon: '🕛' },
  { name: 'Asr', urdu: 'عصر', icon: '🕒' },
  { name: 'Maghrib', urdu: 'مغرب', icon: '🌇' },
  { name: 'Isha', urdu: 'عشاء', icon: '🌙' },
];

// --- Main App ---
const App: React.FC = () => {
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('noor_theme') === 'dark');
  const [location, setLocation] = useState(() => {
    const saved = localStorage.getItem('noor_loc');
    return saved ? JSON.parse(saved) : { lat: 33.6844, lon: 73.0479, city: 'Islamabad' };
  });
  const [prayerData, setPrayerData] = useState<any>(null);
  const [nextPrayer, setNextPrayer] = useState<any>(null);
  const [currentPrayer, setCurrentPrayer] = useState<any>(null);
  const [insight, setInsight] = useState("");
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [error, setError] = useState<string | null>(null);

  // Sync Theme
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem('noor_theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  // Load Prayer Data
  const loadData = useCallback(async (lat: number, lon: number) => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchPrayerTimes(lat, lon);
      setPrayerData(data);
    } catch (e) {
      setError("Could not update timings. Check your connection.");
    } finally {
      setLoading(false);
    }
  }, []);

  // Initialization: Geolocation or Default
  useEffect(() => {
    const init = async () => {
      if (!localStorage.getItem('noor_loc') && navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(async (pos) => {
          const { latitude, longitude } = pos.coords;
          const geo = await getReverseGeocode(latitude, longitude);
          const loc = { lat: latitude, lon: longitude, city: geo.city };
          setLocation(loc);
          localStorage.setItem('noor_loc', JSON.stringify(loc));
          loadData(latitude, longitude);
        }, () => loadData(location.lat, location.lon));
      } else {
        loadData(location.lat, location.lon);
      }
    };
    init();
  }, []);

  // Timer Logic
  useEffect(() => {
    if (!prayerData) return;
    const updateTick = () => {
      const now = new Date();
      const times = Object.entries(prayerData.timings)
        .filter(([k]) => PRAYER_META.some(m => m.name === k))
        .map(([name, time]: [any, any]) => {
          const [h, m] = time.split(':').map(Number);
          const d = new Date();
          d.setHours(h, m, 0, 0);
          return { name, date: d, timeStr: time };
        })
        .sort((a, b) => a.date.getTime() - b.date.getTime());

      let next = times.find(t => t.date.getTime() > now.getTime());
      let curr = [...times].reverse().find(t => t.date.getTime() <= now.getTime()) || times[times.length - 1];

      if (!next) {
        const first = times[0];
        next = { ...first, date: new Date(first.date.getTime() + 86400000) };
      }

      setCurrentPrayer(curr);

      const diff = next.date.getTime() - now.getTime();
      const h = Math.floor(diff / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      setNextPrayer({ ...next, remaining: `${h > 0 ? h + 'h ' : ''}${m}m ${s}s` });
    };

    updateTick();
    const interval = setInterval(updateTick, 1000);
    return () => clearInterval(interval);
  }, [prayerData]);

  // AI Insights on prayer change
  useEffect(() => {
    if (nextPrayer?.name) {
      setInsight(""); // Reset
      getSpiritualInsight(nextPrayer.name).then(setInsight);
    }
  }, [nextPrayer?.name]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    try {
      setLoading(true);
      const res = await getCoordsFromCity(searchQuery);
      const loc = { lat: parseFloat(res.lat), lon: parseFloat(res.lon), city: res.display_name.split(',')[0] };
      setLocation(loc);
      localStorage.setItem('noor_loc', JSON.stringify(loc));
      await loadData(loc.lat, loc.lon);
      setSearchQuery("");
    } catch (e) {
      setError("City not found. Try another city.");
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header / Nav */}
      <nav className="sticky top-0 z-50 glass border-b border-slate-200/50 dark:border-slate-800/50">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 cursor-pointer" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
            <div className="w-9 h-9 bg-emerald-600 rounded-xl flex items-center justify-center text-white shadow-lg shadow-emerald-500/20">
              <Icons.Clock className="w-5 h-5" />
            </div>
            <span className="font-extrabold text-xl tracking-tighter bg-clip-text text-transparent bg-gradient-to-r from-emerald-600 to-teal-500">NOOR</span>
          </div>

          <form onSubmit={handleSearch} className="flex-1 max-w-sm relative hidden sm:block">
            <input 
              type="text" 
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search city (e.g. Lahore, Dubai)..."
              className="w-full bg-slate-100 dark:bg-slate-900/50 border border-transparent focus:border-emerald-500/50 rounded-2xl py-2.5 pl-10 pr-4 text-sm transition-all focus:ring-4 focus:ring-emerald-500/5 outline-none"
            />
            <Icons.MapPin className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          </form>

          <button 
            onClick={() => setDarkMode(!darkMode)}
            className="p-2.5 rounded-2xl bg-slate-100 dark:bg-slate-900 text-slate-500 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 transition-all hover:scale-105"
          >
            {darkMode ? <Icons.Sun className="w-5 h-5" /> : <Icons.Moon className="w-5 h-5" />}
          </button>
        </div>
      </nav>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-6 py-8 space-y-8">
        
        {/* Mobile Search */}
        <form onSubmit={handleSearch} className="relative sm:hidden">
          <input 
            type="text" 
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search city..."
            className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl py-3 pl-11 pr-4 text-sm outline-none shadow-sm"
          />
          <Icons.MapPin className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        </form>

        {error && (
          <div className="p-4 bg-red-50 dark:bg-red-900/10 border border-red-100 dark:border-red-900/30 rounded-2xl text-red-600 dark:text-red-400 text-sm animate-slide-up flex gap-3">
             <span className="font-bold">Error:</span> {error}
          </div>
        )}

        {/* Hero Banner */}
        <section className="animate-slide-up grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 relative overflow-hidden rounded-[2.5rem] bg-slate-900 p-8 sm:p-12 text-white shadow-2xl">
            <div className="relative z-10 space-y-8">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 bg-white/10 rounded-full text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-400 border border-white/5">
                <span className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse"></span>
                Coming Up: {nextPrayer?.name}
              </div>
              <div className="grid sm:grid-cols-2 gap-8 items-end">
                <div>
                  <h2 className="text-8xl sm:text-9xl font-black tracking-tighter leading-none mb-4 arabic">
                    {nextPrayer?.name === 'Fajr' ? 'فجر' : 
                     nextPrayer?.name === 'Sunrise' ? 'طلوع' :
                     nextPrayer?.name === 'Dhuhr' ? 'ظہر' :
                     nextPrayer?.name === 'Asr' ? 'عصر' :
                     nextPrayer?.name === 'Maghrib' ? 'مغرب' : 'عشاء'}
                  </h2>
                  <p className="text-xl sm:text-2xl text-slate-400 font-medium">Starts in <span className="text-white font-mono font-bold">{nextPrayer?.remaining || '--:--'}</span></p>
                </div>
                <div className="glass rounded-3xl p-6 border border-white/10 shadow-xl">
                  <p className="text-[10px] font-bold opacity-50 uppercase tracking-widest mb-1 text-emerald-400">Now Playing</p>
                  <p className="text-2xl font-black uppercase tracking-tight">{currentPrayer?.name || '...'}</p>
                  <p className="text-lg opacity-80 font-mono">{currentPrayer?.timeStr}</p>
                </div>
              </div>
            </div>
            {/* Background Blob */}
            <div className="absolute -bottom-20 -right-20 w-96 h-96 bg-emerald-500/20 rounded-full blur-[120px]"></div>
            <div className="absolute -top-20 -left-20 w-96 h-96 bg-blue-500/10 rounded-full blur-[120px]"></div>
          </div>

          {/* Location & Date Card */}
          <div className="bg-white dark:bg-slate-900 p-8 rounded-[2.5rem] border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between">
            <div className="space-y-6">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 rounded-[1.25rem] flex items-center justify-center">
                  <Icons.MapPin className="w-7 h-7" />
                </div>
                <div>
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Location</p>
                  <h3 className="text-2xl font-bold tracking-tight truncate max-w-[180px]">{location.city}</h3>
                </div>
              </div>
              <div className="h-px bg-slate-100 dark:bg-slate-800"></div>
              {prayerData && (
                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <p className="text-xs font-bold text-emerald-600 bg-emerald-50 dark:bg-emerald-900/20 px-2 py-1 rounded-lg">Hijri Date</p>
                  </div>
                  <p className="text-xl font-bold text-slate-800 dark:text-slate-200">{prayerData.date.hijri.day} {prayerData.date.hijri.month.en} {prayerData.date.hijri.year}</p>
                  <p className="text-sm text-slate-400 font-medium">{prayerData.date.readable}</p>
                </div>
              )}
            </div>
            <button 
              onClick={() => { localStorage.clear(); window.location.reload(); }}
              className="mt-8 py-2 text-xs font-bold uppercase text-slate-400 hover:text-emerald-500 transition-colors text-left flex items-center gap-2 group"
            >
              Reset to Detect Location
              <div className="w-4 h-px bg-slate-200 dark:bg-slate-800 group-hover:w-8 transition-all"></div>
            </button>
          </div>
        </section>

        {/* AI Insight Section */}
        <section className="bg-gradient-to-br from-emerald-50 to-teal-50 dark:from-slate-900/50 dark:to-slate-900/50 p-8 sm:p-12 rounded-[2.5rem] border border-emerald-100/50 dark:border-slate-800 relative overflow-hidden group">
          <div className="relative z-10">
            <div className="flex items-center gap-3 mb-6 text-emerald-600">
              <Icons.Sparkles className="w-6 h-6 animate-pulse" />
              <span className="text-xs font-black uppercase tracking-[0.3em]">Noor Reflection</span>
            </div>
            <div className={`transition-all duration-700 transform ${insight ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}>
              <p className="text-2xl sm:text-3xl font-semibold italic text-slate-800 dark:text-slate-200 leading-tight mb-6">
                "{insight ? insight.split('\n')[0] : 'Thinking of a spiritual reflection...'}"
              </p>
              {insight && insight.split('\n')[1] && (
                <p className="text-3xl sm:text-4xl arabic font-medium text-emerald-600 dark:text-emerald-400 leading-relaxed text-right">
                  {insight.split('\n')[1]}
                </p>
              )}
            </div>
          </div>
          <div className="absolute top-0 right-0 p-12 opacity-[0.03] rotate-12 group-hover:scale-110 transition-transform">
            <Icons.Sparkles className="w-64 h-64" />
          </div>
        </section>

        {/* Prayer Grid */}
        <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 sm:gap-6">
          {prayerData ? PRAYER_META.map(p => {
            const time = prayerData.timings[p.name];
            const isNext = nextPrayer?.name === p.name;
            const isCurrent = currentPrayer?.name === p.name;
            
            return (
              <div 
                key={p.name} 
                className={`group p-6 rounded-[2.25rem] border transition-all duration-500 relative overflow-hidden ${
                  isNext ? 'bg-white dark:bg-slate-900 border-emerald-500 shadow-2xl scale-105 z-10 ring-2 ring-emerald-500/10' : 
                  isCurrent ? 'bg-emerald-50/50 dark:bg-emerald-900/10 border-emerald-100 dark:border-emerald-800' : 
                  'bg-white dark:bg-slate-900 border-slate-100 dark:border-slate-800 hover:border-emerald-200 dark:hover:border-emerald-900/50'
                }`}
              >
                <div className="flex justify-between items-center mb-6">
                  <div className={`w-12 h-12 rounded-2xl flex items-center justify-center text-3xl shadow-sm transition-transform group-hover:scale-110 ${isNext ? 'bg-emerald-600 text-white' : 'bg-slate-50 dark:bg-slate-800'}`}>
                    {p.icon}
                  </div>
                  {isNext && (
                    <span className="flex h-3 w-3 relative">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
                    </span>
                  )}
                </div>
                
                <div className="space-y-1">
                  <p className={`text-[10px] font-bold uppercase tracking-widest ${isNext ? 'text-emerald-600' : 'text-slate-400'}`}>{p.name}</p>
                  <h4 className="text-2xl font-bold">{p.urdu}</h4>
                </div>

                <div className="mt-4 pt-4 border-t border-slate-50 dark:border-slate-800">
                   <p className={`text-2xl font-mono font-black ${isNext ? 'text-emerald-600' : 'text-slate-700 dark:text-slate-300'}`}>{time}</p>
                </div>

                {isNext && <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-500/5 rounded-full -translate-y-1/2 translate-x-1/2"></div>}
              </div>
            );
          }) : (
            Array(6).fill(0).map((_, i) => (
              <div key={i} className="h-56 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-[2.25rem] animate-pulse"></div>
            ))
          )}
        </section>

        {/* Footer */}
        <footer className="text-center py-16 border-t border-slate-200/50 dark:border-slate-800/50">
          <div className="flex flex-col items-center gap-6">
            <div className="flex items-center gap-2 grayscale opacity-50">
              <div className="w-6 h-6 bg-slate-400 rounded-md"></div>
              <span className="font-bold text-sm tracking-widest uppercase">Noor Prayer App</span>
            </div>
            <p className="text-sm text-slate-400 font-medium max-w-sm">
              Helping you stay connected with your faith, wherever you are. Data provided by Aladhan API.
            </p>
            <div className="flex gap-1.5">
              {[...Array(3)].map((_, i) => (
                <div key={i} className="w-1.5 h-1.5 bg-emerald-500/20 rounded-full"></div>
              ))}
            </div>
          </div>
        </footer>
      </main>

      {/* Loading Overlay */}
      {loading && !prayerData && (
        <div className="fixed inset-0 z-[100] bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-6 text-center">
          <div className="w-16 h-16 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mb-6"></div>
          <h2 className="text-2xl font-bold mb-2">Finding your location...</h2>
          <p className="text-slate-400">Loading accurate prayer timings for you.</p>
        </div>
      )}
    </div>
  );
};

// --- Render ---
const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(<App />);
}
