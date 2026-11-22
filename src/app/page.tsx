'use client';

/**
 * THE ESTATE LEDGER — VIDEO STUDIO
 * Prepares the voiceover, builds the frame-accurate timeline, previews
 * the film in real time, and renders the final YouTube-ready MP4 —
 * frame by frame, exactly like the previous film's studio, with the
 * estate's midnight design system underneath.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Slider } from '@/components/ui/slider';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { Play, Pause, RotateCcw, Download, Clapperboard, Loader2, Volume2, FileVideo } from 'lucide-react';

import { drawFrame } from '@/lib/engine/director';
import { renderVideo, pickSaveTarget, probeCapabilities, type EncoderStats, type CapabilityReport } from '@/lib/engine/encode';
import { prepareProject, type PreparedProject, type PipelineProgress, type VoiceSettings } from '@/lib/engine/pipeline';
import { youtubeChapters } from '@/lib/engine/timeline';
import { SCRIPT, CHANNEL_NAME, NEXT_VIDEO_TITLE } from '@/lib/engine/script-data';

type Phase = 'setup' | 'tts' | 'decode' | 'timeline' | 'mix' | 'ready' | 'rendering' | 'done';

const VOICES = [
  { id: 'en-US-AndrewMultilingualNeural', label: 'Andrew — deep, warm, premium (recommended)' },
  { id: 'en-US-ChristopherNeural', label: 'Christopher — documentary narrator' },
  { id: 'en-US-BrianMultilingualNeural', label: 'Brian — confident, measured' },
  { id: 'en-US-AvaMultilingualNeural', label: 'Ava — warm, premium female' },
  { id: 'en-GB-RyanNeural', label: 'Ryan — British, understated' },
];

const TOTAL_WORDS = SCRIPT.reduce(
  (n, ch) => n + ch.beats.reduce((m, b) => m + b.vo.split(/\s+/).filter(Boolean).length, 0),
  0
);

export default function Studio() {
  const { toast } = useToast();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number | null>(null);
  const [phase, setPhase] = useState<Phase>('setup');
  const [progress, setProgress] = useState<PipelineProgress>({ phase: 'idle', detail: '', done: 0, total: 1 });
  const [project, setProject] = useState<PreparedProject | null>(null);
  const [playing, setPlaying] = useState(false);
  const [tMs, setTMs] = useState(0);
  const [renderStats, setRenderStats] = useState<EncoderStats | null>(null);
  const [caps, setCaps] = useState<CapabilityReport | null>(null);
  const [voice, setVoice] = useState<string>(VOICES[0].id);
  const [rate, setRate] = useState(-4);
  const [bgmVolume, setBgmVolume] = useState(0.5);
  const [voVolume, setVoVolume] = useState(1.0);
  const [resolution, setResolution] = useState<'1080' | '720'>('1080');

  useEffect(() => {
    probeCapabilities().then(setCaps);
  }, []);

  // the live preview clock
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = 1280;
    canvas.height = 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let last = performance.now();
    let raf = 0;
    const loop = (now: number) => {
      const dt = now - last;
      last = now;
      if (playing && project) {
        setTMs((prev) => {
          const next = prev + dt;
          if (next >= project.timeline.durationMs) return 0;
          return next;
        });
      }
      if (project) {
        drawFrame(ctx, project.timeline, tMs, {
          captions: 'karaoke',
          channelName: CHANNEL_NAME,
          nextVideoTitle: NEXT_VIDEO_TITLE,
          watermark: true,
          progressBar: true,
        });
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [project, playing, tMs]);

  const prepare = useCallback(async () => {
    try {
      setPhase('tts');
      const settings: VoiceSettings = { voice, rate, pitch: 0 };
      const prj = await prepareProject(settings, { bgmVolume, voVolume, fps: 30 }, setProgress);
      setProject(prj);
      setPhase('ready');
      setTMs(0);
      toast({ title: 'The film is prepared', description: `${(prj.timeline.durationMs / 60000).toFixed(1)} minutes, ${prj.timeline.totalFrames} frames.` });
    } catch (e) {
      setPhase('setup');
      toast({ title: 'Preparation failed', description: e instanceof Error ? e.message : String(e) });
    }
  }, [voice, rate, bgmVolume, voVolume, toast]);

  const renderFull = useCallback(async () => {
    if (!project || !canvasRef.current) return;
    setPhase('rendering');
    try {
      const target = await pickSaveTarget(`estate-ledger-${Date.now()}.mp4`);
      await renderVideo({
        timeline: project.timeline,
        mixBuffer: project.mixBuffer,
        canvas: canvasRef.current,
        options: {
          captions: 'karaoke',
          channelName: CHANNEL_NAME,
          nextVideoTitle: NEXT_VIDEO_TITLE,
          watermark: true,
          progressBar: true,
        },
        writable: target,
        width: resolution === '1080' ? 1920 : 1280,
        height: resolution === '1080' ? 1080 : 720,
        frameLimitMs: undefined,
        onProgress: setRenderStats,
      });
      setPhase('done');
      toast({ title: 'Render complete', description: 'The estate MP4 is saved — upload it to YouTube.' });
    } catch (e) {
      setPhase('ready');
      toast({ title: 'Render failed', description: e instanceof Error ? e.message : String(e) });
    }
  }, [project, resolution, toast]);

  const testRender6s = useCallback(async () => {
    if (!project || !canvasRef.current) return;
    setPhase('rendering');
    try {
      const target = await pickSaveTarget(`estate-test-${Date.now()}.mp4`);
      await renderVideo({
        timeline: project.timeline,
        mixBuffer: project.mixBuffer,
        canvas: canvasRef.current,
        options: { captions: 'karaoke', channelName: CHANNEL_NAME, nextVideoTitle: NEXT_VIDEO_TITLE },
        writable: target,
        audioDurationMs: 6000,
        frameLimitMs: 6000,
        onProgress: setRenderStats,
      });
      setPhase('ready');
      toast({ title: 'Test render saved (6s)' });
    } catch (e) {
      setPhase('ready');
      toast({ title: 'Test render failed', description: e instanceof Error ? e.message : String(e) });
    }
  }, [project, toast]);

  const chapters = useMemo(() => (project ? youtubeChapters(project.timeline) : ''), [project]);

  const busy = phase === 'tts' || phase === 'decode' || phase === 'timeline' || phase === 'mix';
  const total = Math.max(1, progress.total);

  return (
    <main className="estate-gradient min-h-screen">
      <div className="mx-auto max-w-6xl px-6 py-10">
        {/* the masthead */}
        <header className="mb-10">
          <div className="estate-kicker text-[13px] text-primary/90">THE ESTATE LEDGER</div>
          <h1 className="estate-serif mt-2 text-5xl font-semibold tracking-tight text-foreground">
            Family Governance &amp; Succession
          </h1>
          <p className="mt-2 text-muted-foreground">
            Episode 5 · The Soft Side of Wealth · {TOTAL_WORDS.toLocaleString()} words · rendered frame by frame
          </p>
        </header>

        <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
          {/* the screen */}
          <Card className="border-primary/20 bg-black/30">
            <CardContent className="p-4">
              <div className="relative overflow-hidden rounded-xl border border-primary/10">
                <canvas ref={canvasRef} className="block w-full" />
                {!project && (
                  <div className="absolute inset-0 grid place-content-center bg-black/60 text-center">
                    <div className="estate-kicker text-xs text-primary/80">THE ESTATE STUDY AT DUSK</div>
                    <div className="estate-serif mt-3 text-3xl text-foreground/90">
                      Prepare the film to open the doors
                    </div>
                  </div>
                )}
              </div>
              {/* the transport */}
              <div className="mt-4 flex items-center gap-3">
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => setPlaying((p) => !p)}
                  disabled={!project}
                >
                  {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setTMs(0)}
                  disabled={!project}
                >
                  <RotateCcw className="h-4 w-4" />
                </Button>
                <input
                  type="range"
                  min={0}
                  max={project?.timeline.durationMs ?? 1000}
                  value={tMs}
                  onChange={(e) => {
                    setPlaying(false);
                    setTMs(Number(e.target.value));
                  }}
                  className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-muted accent-[hsl(42_62%_61%)]"
                />
                <span className="w-24 text-right font-mono text-xs text-muted-foreground">
                  {(tMs / 1000).toFixed(1)}s
                </span>
              </div>
            </CardContent>
          </Card>

          {/* the control room */}
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="estate-serif text-2xl">Look &amp; sound</CardTitle>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="space-y-2">
                  <Label>The narrator</Label>
                  <Select value={voice} onValueChange={setVoice}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {VOICES.map((v) => (
                        <SelectItem key={v.id} value={v.id}>
                          {v.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Read pace ({rate > 0 ? '+' : ''}{rate}%)</Label>
                  <Slider value={[rate]} min={-14} max={8} step={1} onValueChange={([v]) => setRate(v)} />
                </div>
                <div className="flex items-center gap-2">
                  <Volume2 className="h-4 w-4 text-muted-foreground" />
                  <span className="text-xs text-muted-foreground">Score</span>
                  <Slider value={[bgmVolume * 100]} min={0} max={100} onValueChange={([v]) => setBgmVolume(v / 100)} />
                </div>
                <div className="flex items-center gap-2">
                  <Volume2 className="h-4 w-4 text-muted-foreground" />
                  <span className="text-xs text-muted-foreground">Voice</span>
                  <Slider value={[voVolume * 100]} min={30} max={130} onValueChange={([v]) => setVoVolume(v / 100)} />
                </div>
                <div className="space-y-2">
                  <Label>Resolution</Label>
                  <Select value={resolution} onValueChange={(v) => setResolution(v as '1080' | '720')}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1080">1080p — YouTube master</SelectItem>
                      <SelectItem value="720">720p — faster render</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="estate-serif text-2xl">Make the film</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {busy && (
                  <div className="space-y-2">
                    <Progress value={(progress.done / total) * 100} />
                    <p className="text-xs text-muted-foreground">{progress.detail}</p>
                  </div>
                )}
                <Button
                  className="w-full bg-primary text-primary-foreground hover:bg-primary/90"
                  onClick={prepare}
                  disabled={busy}
                >
                  {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Clapperboard className="mr-2 h-4 w-4" />}
                  {project ? 'Re-prepare the film' : 'Prepare the film'}
                </Button>
                {project && (
                  <>
                    <Separator />
                    <Button variant="outline" className="w-full" onClick={testRender6s}>
                      <FileVideo className="mr-2 h-4 w-4" />
                      Test render · 6s
                    </Button>
                    <Button
                      className="w-full bg-primary text-primary-foreground hover:bg-primary/90"
                      onClick={renderFull}
                      disabled={phase === 'rendering'}
                    >
                      {phase === 'rendering' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
                      Render the full MP4
                    </Button>
                    {renderStats && (
                      <div className="rounded-lg border border-primary/20 bg-black/30 p-3 font-mono text-[11px] leading-relaxed text-muted-foreground">
                        <div>frame {renderStats.frame}/{renderStats.totalFrames}</div>
                        <div>{renderStats.fps.toFixed(1)} fps · eta {Math.ceil(renderStats.etaMs / 60000)}m</div>
                        <div>{(renderStats.bytes / 1e6).toFixed(1)} MB · {renderStats.sceneLabel}</div>
                      </div>
                    )}
                  </>
                )}
              </CardContent>
            </Card>

            {project && (
              <Card>
                <CardHeader>
                  <CardTitle className="estate-serif text-2xl">Upload kit</CardTitle>
                </CardHeader>
                <CardContent>
                  <pre className="max-h-56 overflow-auto whitespace-pre-wrap rounded-lg border border-primary/20 bg-black/30 p-3 font-mono text-[11px] leading-relaxed text-muted-foreground">
                    {chapters}
                  </pre>
                  <p className="mt-3 text-xs text-muted-foreground">
                    Every source, the description, tags and the pinned comment live in
                    Family_Governance_Succession_SCRIPT.md — copy them from the publishing kit.
                  </p>
                </CardContent>
              </Card>
            )}
          </div>
        </div>

        <footer className="mt-14 text-center text-xs text-muted-foreground">
          <Badge variant="outline" className="border-primary/40 text-primary">
            {caps && caps.videoCodec ? `WebCodecs hardware encoding ready (${caps.videoCodec})` : caps?.fileSystemAccess ? 'Ready — MediaRecorder fallback' : 'Open in Chrome or Edge for the full render'}
          </Badge>
          <p className="mt-3">
            The Estate Ledger renders everything locally — frames in the browser, the score offline.
          </p>
        </footer>
      </div>
    </main>
  );
}
