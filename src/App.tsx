import { useEffect, useMemo, useRef, useState } from 'react';
import { AudioLines, BookOpen, ChevronDown, CircleHelp, Heart, Library, Maximize2, MoreHorizontal, Pause, Play, Plus, Repeat2, Search, Settings, Shuffle, SkipBack, SkipForward, SlidersHorizontal, Sparkles, Volume2, X } from 'lucide-react';

type Word = { text: string; start: number; end: number };
type LyricLine = { id: number; words: Word[] };
const demoLines: LyricLine[] = [
  { id: 1, words: [{text:'Kaise',start:0,end:0.55},{text:'kahun',start:0.55,end:1.05},{text:'main,',start:1.05,end:1.45},{text:'kya',start:1.45,end:1.8},{text:'hai',start:1.8,end:2.1},{text:'yeh',start:2.1,end:2.6}] },
  { id: 2, words: [{text:'Zeher',start:2.8,end:3.35},{text:'hai',start:3.35,end:3.65},{text:'ya',start:3.65,end:3.9},{text:'nasha',start:3.9,end:4.55},{text:'hai',start:4.55,end:4.85},{text:'tu',start:4.85,end:5.35}] },
  { id: 3, words: [{text:'Jo',start:5.55,end:5.8},{text:'har',start:5.8,end:6.05},{text:'dafa,',start:6.05,end:6.55},{text:'chadh',start:6.55,end:6.95},{text:'jaata',start:6.95,end:7.45},{text:'hai',start:7.45,end:7.8}] },
  { id: 4, words: [{text:'Dil',start:8,end:8.3},{text:'ke',start:8.3,end:8.55},{text:'raaste',start:8.55,end:9.15},{text:'mein',start:9.15,end:9.55},{text:'tu',start:9.55,end:9.9}] },
];
const duration = 210;
function App() {
  const [playing,setPlaying] = useState(false);
  const [time,setTime] = useState(3.9);
  const [volume,setVolume] = useState(72);
  const [activeTab,setActiveTab] = useState('Now Playing');
  const [liked,setLiked] = useState(false);
  const [fileName,setFileName] = useState('');
  const [audioUrl,setAudioUrl] = useState('');
  const [showSettings,setShowSettings] = useState(false);
  const [glow,setGlow] = useState(true);
  const [network,setNetwork] = useState(true);
  const [shuffle,setShuffle] = useState(false);
  const [repeat,setRepeat] = useState(false);
  const [trackDuration,setTrackDuration] = useState(210);
  const audioRef = useRef<HTMLAudioElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const currentLine = useMemo(() => demoLines.findIndex((line,i) => {
    const first=line.words[0].start, last=line.words[line.words.length-1].end;
    return time >= first && time <= last || (i===demoLines.length-1 && time>last);
  }),[time]);
  const lineIndex = Math.max(0,currentLine);
  const activeWord = demoLines[lineIndex].words.findIndex(w=>time>=w.start && time<w.end);
  useEffect(()=>{ if(!playing || audioUrl) return; const id=window.setInterval(()=>setTime(t=>t>=10?0:t+0.04),40); return ()=>window.clearInterval(id); },[playing,audioUrl]);
  useEffect(()=>{const a=audioRef.current;if(!a)return; a.volume=volume/100;},[volume,audioUrl]);
  const toggle = () => { if(audioUrl && audioRef.current){ if(playing) audioRef.current.pause(); else void audioRef.current.play().catch(()=>setPlaying(false)); } setPlaying(v=>!v); };
  const loadFile=(file?:File)=>{if(!file)return; if(audioUrl)URL.revokeObjectURL(audioUrl); const url=URL.createObjectURL(file);setAudioUrl(url);setFileName(file.name);setTime(0);setPlaying(false);};
  const seek=(value:number)=>{if(audioUrl&&audioRef.current)audioRef.current.currentTime=value;setTime(value);};
  const elapsed=(s:number)=>{const m=Math.floor(s/60),sec=Math.floor(s%60);return `${m}:${String(sec).padStart(2,'0')}`;};
  const visibleLine=(idx:number)=>demoLines[Math.min(demoLines.length-1,Math.max(0,idx))];
  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><span className="brand-mark">✦</span> StageLight</div>
      <div className="nav-list">{[{name:'Now Playing',icon:Play},{name:'Library',icon:Library},{name:'Playlists',icon:BookOpen},{name:'Lyrics',icon:AudioLines},{name:'Visuals',icon:Sparkles}].map(({name,icon:Icon})=><button key={name} className={activeTab===name?'nav-item selected':'nav-item'} onClick={()=>setActiveTab(name)}><Icon size={19}/>{name}</button>)}</div>
      <button className="nav-item settings-link" onClick={()=>setShowSettings(true)}><Settings size={19}/>Settings</button>
      <div className="sidebar-bottom"><div className="tiny-orb"/>Your music, in motion.</div>
    </aside>
    <main className="main-view">
      <header className="topbar"><div className="breadcrumb">YOUR SPACE <span>/</span> {activeTab.toUpperCase()}</div><div className="top-actions"><button className="icon-button" title="Choose audio" onClick={()=>fileRef.current?.click()}><Plus size={18}/></button><button className="icon-button" title="Settings" onClick={()=>setShowSettings(true)}><SlidersHorizontal size={18}/></button><button className="icon-button" title="Fullscreen" onClick={()=>document.documentElement.requestFullscreen?.()}><Maximize2 size={18}/></button></div></header>
      <section className="stage">
        <div className="ambient ambient-one"/><div className="ambient ambient-two"/>
        {network&&<svg className="constellation" viewBox="0 0 1100 650" preserveAspectRatio="none" aria-hidden="true"><g className="net-lines"><path d="M80 180 L205 270 L320 190 L420 315 L540 230 L650 330 L770 170 L900 260 L1020 140"/><path d="M205 270 L180 430 L340 500 L420 315 M650 330 L700 470 L880 430 L900 260 M770 170 L820 70 L1020 140"/><path d="M320 190 L350 70 L540 230 L620 90 L820 70"/></g>{[[80,180],[205,270],[320,190],[420,315],[540,230],[650,330],[770,170],[900,260],[1020,140],[180,430],[340,500],[700,470],[880,430],[820,70],[620,90],[350,70]].map(([x,y],i)=><circle key={i} cx={x} cy={y} r={i%3===0?3.5:2} className="net-node" style={{animationDelay:`${i*.23}s`}}/>)}</svg>}
        <div className="stage-meta"><span className="live-dot"/> LIVE LYRIC SESSION <span className="meta-divider"/> SAMPLE TIMING</div>
        <div className="lyrics-wrap">
          <p className="lyric-neighbor">{visibleLine(lineIndex-1).words.map(w=>w.text).join(' ')}</p>
          <div className="lyric-current" aria-label={demoLines[lineIndex].words.map(w=>w.text).join(' ')}>{demoLines[lineIndex].words.map((w,i)=><span key={i} className={i===activeWord?(glow?'word active':'word current'):i<activeWord?'word sung':'word'}>{w.text}{' '}</span>)}</div>
          <p className="lyric-neighbor next">{visibleLine(lineIndex+1).words.map(w=>w.text).join(' ')}</p>
          <p className="stage-hint">WORDS FOLLOW THE MUSIC. THE LINE STAYS.</p>
        </div>
        <div className="visualizer">{Array.from({length:76},(_,i)=><i key={i} style={{height:`${5+Math.abs(Math.sin(i*.48)*Math.cos(i*.17))*35}px`,opacity:.25+Math.abs(Math.sin(i*.21))*.6}}/>)}</div>
        <div className="right-rail"><button className="rail-active" title="Audio response"><AudioLines size={19}/></button><button title="Constellation" onClick={()=>setNetwork(v=>!v)}><Sparkles size={18}/></button><button title="Display settings" onClick={()=>setShowSettings(true)}><SlidersHorizontal size={18}/></button></div>
      </section>
      <footer className="player">
        <div className="track-info"><div className="cover"><span>✦</span></div><div className="track-copy"><strong>{fileName||'Zeher'}</strong><span>{fileName?'Local audio':'Talhah Yunus · Demo track'}</span></div><button className={liked?'heart liked':'heart'} onClick={()=>setLiked(v=>!v)}><Heart size={20} fill={liked?'currentColor':'none'}/></button></div>
        <div className="playback"><div className="progress-row"><span>{elapsed(time)}</span><input aria-label="Seek" type="range" min="0" max={audioUrl?trackDuration:10} step=".01" value={Math.min(time,audioUrl?trackDuration:10)} onChange={e=>seek(Number(e.target.value))}/><span>{audioUrl?elapsed(trackDuration):'0:10'}</span></div><div className="transport"><button className={shuffle?"control-on":""} title={shuffle?"Shuffle on":"Shuffle off"} aria-pressed={shuffle} onClick={()=>setShuffle(v=>!v)}><Shuffle size={17}/></button><button title="Restart track" onClick={()=>seek(0)}><SkipBack size={19}/></button><button className="play-button" onClick={toggle}>{playing?<Pause size={23} fill="currentColor"/>:<Play size={23} fill="currentColor"/>}</button><button title="Next track unavailable in preview" onClick={()=>{seek(0);setPlaying(false);}}><SkipForward size={19}/></button><button className={repeat?"control-on":""} title={repeat?"Repeat on":"Repeat off"} aria-pressed={repeat} onClick={()=>setRepeat(v=>!v)}><Repeat2 size={18}/></button></div></div>
        <div className="volume"><Volume2 size={18}/><input aria-label="Volume" type="range" min="0" max="100" value={volume} onChange={e=>setVolume(Number(e.target.value))}/></div>
      </footer>
      <input ref={fileRef} className="hidden" type="file" accept="audio/*" onChange={e=>loadFile(e.target.files?.[0])}/>
      {audioUrl&&<audio ref={audioRef} src={audioUrl} onLoadedMetadata={e=>setTrackDuration(e.currentTarget.duration||duration)} onTimeUpdate={e=>setTime(e.currentTarget.currentTime)} onEnded={()=>{if(repeat&&audioRef.current){audioRef.current.currentTime=0;void audioRef.current.play();}else setPlaying(false);}} />}
    </main>
    {showSettings&&<div className="modal-backdrop" onClick={()=>setShowSettings(false)}><section className="settings-panel" onClick={e=>e.stopPropagation()}><div className="settings-head"><div><span className="eyebrow">MAKE IT YOURS</span><h2>Visual settings</h2></div><button className="icon-button" onClick={()=>setShowSettings(false)}><X size={18}/></button></div><label className="setting-row"><span><b>Constellation network</b><small>Show connected stars behind the lyrics</small></span><input type="checkbox" checked={network} onChange={e=>setNetwork(e.target.checked)}/></label><label className="setting-row"><span><b>Word glow</b><small>Give the active word a soft highlight</small></span><input type="checkbox" checked={glow} onChange={e=>setGlow(e.target.checked)}/></label><p className="settings-note">This preview uses sample word timestamps. Your uploaded audio plays normally, but lyrics will not follow it until you import matching timestamped lyrics (LRC or word-timing data).</p></section></div>}
    <div className="help-pill"><CircleHelp size={14}/> StageLight preview <span>·</span> <button onClick={()=>fileRef.current?.click()}>Add your song</button></div>
  </div>;
}
export default App;
