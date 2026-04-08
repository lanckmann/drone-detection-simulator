import React, { useState } from 'react';
import { SimulationState } from '../types';
import {
  ClassificationResult, TargetCategory, InterceptionMission,
  InterceptionAction, JammingEffect, AdvancedMetrics, ScenarioConfig
} from '../types/advanced';
import { CATEGORY_LABELS } from '../engine/classification';
import { PREDEFINED_SCENARIOS } from '../engine/scenarios';
import {
  Crosshair, ShieldAlert, Bug, Bird, Radio, Zap,
  Swords, Play, Target, AlertTriangle, ChevronDown, ChevronUp
} from 'lucide-react';

interface Props {
  state: SimulationState;
  onSpawnBirds: (species: string, behavior: string, count: number) => void;
  onSpawnJammer: (jammingType: string) => void;
  onLaunchInterception: (trackId: string, action: InterceptionAction) => void;
  onActivateScenario: (scenario: ScenarioConfig) => void;
  onToggleAutoEngage: () => void;
}

const THREAT_COLORS: Record<string, string> = {
  none: 'text-gray-500',
  low: 'text-emerald-400',
  medium: 'text-amber-400',
  high: 'text-red-400',
  critical: 'text-red-500',
};

const CAT_COLORS: Record<TargetCategory, string> = {
  classic_drone: 'text-blue-400',
  jammer_drone: 'text-red-400',
  biomimetic_drone: 'text-purple-400',
  real_bird: 'text-amber-400',
  unknown: 'text-gray-400',
};

const CAT_BG: Record<TargetCategory, string> = {
  classic_drone: 'bg-blue-500/15 border-blue-500/30',
  jammer_drone: 'bg-red-500/15 border-red-500/30',
  biomimetic_drone: 'bg-purple-500/15 border-purple-500/30',
  real_bird: 'bg-amber-500/15 border-amber-500/30',
  unknown: 'bg-gray-500/15 border-gray-500/30',
};

const AdvancedPanel: React.FC<Props> = ({
  state, onSpawnBirds, onSpawnJammer, onLaunchInterception,
  onActivateScenario, onToggleAutoEngage
}) => {
  const [openSection, setOpenSection] = useState<string>('scenarios');
  const adv = state.advanced;

  const toggle = (s: string) => setOpenSection(openSection === s ? '' : s);

  return (
    <div className="space-y-3">

      {/* === SCENARIOS === */}
      <Section title="Scénarios de test" icon={<Play size={14} />} id="scenarios" open={openSection} toggle={toggle}>
        <div className="space-y-2 max-h-48 overflow-y-auto">
          {PREDEFINED_SCENARIOS.map(sc => (
            <div key={sc.id} className="bg-gray-800/50 rounded-lg p-2.5 border border-gray-700/50">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-medium text-gray-200">{sc.name}</span>
                <span className={`badge border text-[10px] ${
                  sc.category === 'jamming' ? 'bg-red-500/15 border-red-500/30 text-red-400' :
                  sc.category === 'confusion' ? 'bg-amber-500/15 border-amber-500/30 text-amber-400' :
                  sc.category === 'interception' ? 'bg-blue-500/15 border-blue-500/30 text-blue-400' :
                  'bg-gray-500/15 border-gray-500/30 text-gray-400'
                }`}>
                  {sc.category}
                </span>
              </div>
              <p className="text-[10px] text-gray-500 mb-1.5 line-clamp-2">{sc.description}</p>
              <button
                className="btn-primary btn-sm w-full text-[10px]"
                onClick={() => onActivateScenario(sc)}
              >
                <Play size={10} /> Lancer
              </button>
            </div>
          ))}
        </div>
        {adv.activeScenario && (
          <div className="mt-2 p-2 bg-blue-500/10 border border-blue-500/20 rounded-lg">
            <div className="text-xs text-blue-400 font-medium">Scénario actif: {adv.activeScenario.name}</div>
            <div className="text-[10px] text-gray-500 mt-0.5">
              Durée suggérée: {adv.activeScenario.duration}s
            </div>
          </div>
        )}
      </Section>

      {/* === SPAWN ADVANCED === */}
      <Section title="Menaces avancées" icon={<Bug size={14} />} id="spawn" open={openSection} toggle={toggle}>
        <div className="space-y-2">
          <div className="text-[10px] text-gray-500 uppercase tracking-wider">Drones brouilleurs</div>
          <div className="grid grid-cols-2 gap-1.5">
            {(['broadband', 'intermittent', 'directional', 'gps', 'command_link'] as const).map(jt => (
              <button
                key={jt}
                className="btn-sm bg-red-900/30 hover:bg-red-800/40 text-red-300 border border-red-800/30 rounded text-[10px]"
                onClick={() => onSpawnJammer(jt)}
              >
                <Zap size={10} /> {jt.replace('_', ' ')}
              </button>
            ))}
          </div>

          <div className="text-[10px] text-gray-500 uppercase tracking-wider mt-3">Oiseaux</div>
          <div className="grid grid-cols-2 gap-1.5">
            <button className="btn-sm bg-amber-900/20 hover:bg-amber-800/30 text-amber-300 border border-amber-800/30 rounded text-[10px]"
              onClick={() => onSpawnBirds('pigeon', 'flock', 5)}>
              <Bird size={10} /> Vol pigeons
            </button>
            <button className="btn-sm bg-amber-900/20 hover:bg-amber-800/30 text-amber-300 border border-amber-800/30 rounded text-[10px]"
              onClick={() => onSpawnBirds('starling', 'flock', 8)}>
              <Bird size={10} /> Essaim étourneaux
            </button>
            <button className="btn-sm bg-amber-900/20 hover:bg-amber-800/30 text-amber-300 border border-amber-800/30 rounded text-[10px]"
              onClick={() => onSpawnBirds('hawk', 'circling', 1)}>
              <Bird size={10} /> Rapace
            </button>
            <button className="btn-sm bg-amber-900/20 hover:bg-amber-800/30 text-amber-300 border border-amber-800/30 rounded text-[10px]"
              onClick={() => onSpawnBirds('seagull', 'migrating', 4)}>
              <Bird size={10} /> Migration mouettes
            </button>
          </div>

          <div className="mt-2 text-xs text-gray-500">
            Brouilleurs: <span className="text-red-400 font-medium">{adv.jammerDrones.length}</span>
            {' '}| Oiseaux: <span className="text-amber-400 font-medium">{adv.birds.length}</span>
          </div>
        </div>
      </Section>

      {/* === JAMMING STATUS === */}
      {adv.jammingEffects.length > 0 && (
        <Section title={`Brouillage actif (${adv.jammingEffects.length})`} icon={<ShieldAlert size={14} />} id="jamming" open={openSection} toggle={toggle}>
          <div className="space-y-1.5">
            {groupJammingEffects(adv.jammingEffects).map((g, i) => (
              <div key={i} className="flex items-center gap-2 bg-red-900/20 rounded-lg p-2 border border-red-800/30">
                <Zap size={12} className="text-red-400 shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="text-xs text-red-300">{g.type} → {g.sensor}</div>
                  <div className="flex items-center gap-1 mt-0.5">
                    <div className="flex-1 h-1 bg-gray-700 rounded-full overflow-hidden">
                      <div className="h-full bg-red-500 rounded-full" style={{ width: `${(1 - g.degradation) * 100}%` }} />
                    </div>
                    <span className="text-[10px] text-red-400">{((1 - g.degradation) * 100).toFixed(0)}%</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Section>
      )}

      {/* === CLASSIFICATION === */}
      <Section title={`Classification (${adv.classifications.length})`} icon={<Target size={14} />} id="classification" open={openSection} toggle={toggle}>
        {adv.classifications.length === 0 ? (
          <div className="text-gray-600 text-xs text-center py-2">Aucune classification</div>
        ) : (
          <div className="space-y-1.5 max-h-48 overflow-y-auto">
            {adv.classifications.slice(-10).map(cls => (
              <div key={cls.targetId} className={`rounded-lg p-2 border ${CAT_BG[cls.bestCategory]}`}>
                <div className="flex items-center justify-between mb-1">
                  <span className={`text-xs font-bold ${CAT_COLORS[cls.bestCategory]}`}>
                    {CATEGORY_LABELS[cls.bestCategory]}
                  </span>
                  <span className={`text-[10px] font-medium ${THREAT_COLORS[cls.threatLevel]}`}>
                    {cls.threatLevel.toUpperCase()}
                  </span>
                </div>
                {/* Probability bars */}
                <div className="space-y-0.5">
                  {(Object.entries(cls.probabilities) as [TargetCategory, number][])
                    .filter(([, p]) => p > 0.05)
                    .sort((a, b) => b[1] - a[1])
                    .slice(0, 3)
                    .map(([cat, prob]) => (
                      <div key={cat} className="flex items-center gap-1">
                        <span className="text-[9px] text-gray-400 w-16 truncate">{CATEGORY_LABELS[cat]?.slice(0, 10)}</span>
                        <div className="flex-1 h-1 bg-gray-700/50 rounded-full overflow-hidden">
                          <div className={`h-full rounded-full ${
                            cat === cls.bestCategory ? 'bg-current' : 'bg-gray-500'
                          }`} style={{ width: `${prob * 100}%`, color: 'inherit' }} />
                        </div>
                        <span className="text-[9px] text-gray-400 w-7 text-right">{(prob * 100).toFixed(0)}%</span>
                      </div>
                    ))}
                </div>
                {/* Top justification */}
                {cls.justification.length > 0 && (
                  <div className="text-[9px] text-gray-500 mt-1 line-clamp-2">
                    {cls.justification[0]}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Section>

      {/* === INTERCEPTION === */}
      <Section title="Interception" icon={<Swords size={14} />} id="interception" open={openSection} toggle={toggle}>
        <div className="flex items-center justify-between mb-2">
          <button
            className={`btn-sm rounded text-[10px] ${
              adv.interceptionConfig.autoEngage
                ? 'bg-emerald-600/20 text-emerald-400 border border-emerald-500/30'
                : 'bg-gray-800 text-gray-400 border border-gray-700'
            }`}
            onClick={onToggleAutoEngage}
          >
            {adv.interceptionConfig.autoEngage ? 'Auto-engage: ON' : 'Auto-engage: OFF'}
          </button>
          <span className="text-[10px] text-gray-500">
            Missions: {adv.interceptionMissions.length}
          </span>
        </div>

        {/* Manual interception on active tracks */}
        {state.tracks.filter(t => t.isActive && (t.threatLevel === 'high' || t.threatLevel === 'critical')).length > 0 && (
          <div className="mb-2">
            <div className="text-[10px] text-gray-500 uppercase tracking-wider mb-1">Cibles engageables</div>
            {state.tracks
              .filter(t => t.isActive && (t.threatLevel === 'high' || t.threatLevel === 'critical'))
              .slice(0, 3)
              .map(track => (
                <div key={track.id} className="flex items-center gap-1 mb-1">
                  <span className="text-[10px] text-gray-300 w-14 truncate">{track.id.slice(-5)}</span>
                  <button className="btn-sm text-[9px] bg-blue-800/30 text-blue-300 rounded px-1.5 py-0.5"
                    onClick={() => onLaunchInterception(track.id, 'defender_launch')}>
                    <Crosshair size={9} /> Intercept
                  </button>
                  <button className="btn-sm text-[9px] bg-purple-800/30 text-purple-300 rounded px-1.5 py-0.5"
                    onClick={() => onLaunchInterception(track.id, 'electronic_neutralization')}>
                    <Zap size={9} /> E-Neut
                  </button>
                </div>
              ))}
          </div>
        )}

        {/* Mission log */}
        <div className="space-y-1 max-h-32 overflow-y-auto">
          {adv.interceptionMissions.slice(-5).reverse().map(m => (
            <div key={m.id} className={`text-[10px] p-1.5 rounded border ${
              m.status === 'success' ? 'bg-emerald-900/20 border-emerald-800/30 text-emerald-400' :
              m.status === 'failed' ? 'bg-red-900/20 border-red-800/30 text-red-400' :
              'bg-blue-900/20 border-blue-800/30 text-blue-400'
            }`}>
              <span className="font-medium">{m.action}</span>
              {' → '}{m.status}
              {m.outcome && ` (${m.outcome})`}
              <span className="text-gray-500"> P={(m.successProbability * 100).toFixed(0)}%</span>
            </div>
          ))}
        </div>
      </Section>

      {/* === ADVANCED METRICS === */}
      <Section title="Métriques avancées" icon={<AlertTriangle size={14} />} id="advMetrics" open={openSection} toggle={toggle}>
        <AdvancedMetricsDisplay metrics={adv.advancedMetrics} />
      </Section>
    </div>
  );
};

// === Sub-components ===

function Section({ title, icon, id, open, toggle, children }: {
  title: string; icon: React.ReactNode; id: string;
  open: string; toggle: (s: string) => void; children: React.ReactNode;
}) {
  const isOpen = open === id;
  return (
    <div className="panel">
      <button
        className="w-full flex items-center justify-between text-sm font-semibold uppercase tracking-wider text-gray-400"
        onClick={() => toggle(id)}
      >
        <span className="flex items-center gap-2">{icon} {title}</span>
        {isOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
      </button>
      {isOpen && <div className="mt-3">{children}</div>}
    </div>
  );
}

function AdvancedMetricsDisplay({ metrics: m }: { metrics: AdvancedMetrics }) {
  return (
    <div className="space-y-2 text-xs">
      <MetricRow label="Confusion oiseau→drone" value={`${(m.birdDroneConfusionRate * 100).toFixed(1)}%`}
        color={m.birdDroneConfusionRate < 0.2 ? 'text-emerald-400' : 'text-red-400'} />
      <MetricRow label="Confusion drone→oiseau" value={`${(m.droneBirdConfusionRate * 100).toFixed(1)}%`}
        color={m.droneBirdConfusionRate < 0.1 ? 'text-emerald-400' : 'text-red-400'} />
      <MetricRow label="Détection biomimétiques" value={`${(m.biomimeticDetectionRate * 100).toFixed(1)}%`}
        color={m.biomimeticDetectionRate > 0.7 ? 'text-emerald-400' : 'text-amber-400'} />
      <MetricRow label="Détection brouilleurs" value={`${(m.jammerDetectionRate * 100).toFixed(1)}%`}
        color={m.jammerDetectionRate > 0.7 ? 'text-emerald-400' : 'text-amber-400'} />
      <MetricRow label="Impact moyen brouillage" value={`${(m.avgJammingImpact * 100).toFixed(1)}%`}
        color={m.avgJammingImpact < 0.3 ? 'text-emerald-400' : 'text-red-400'} />
      <MetricRow label="Robustesse sous brouillage" value={`${(m.robustnessUnderJamming * 100).toFixed(1)}%`}
        color={m.robustnessUnderJamming > 0.6 ? 'text-emerald-400' : 'text-red-400'} />
      <MetricRow label="Détection drones silencieux" value={`${(m.silentDroneDetectionRate * 100).toFixed(1)}%`}
        color={m.silentDroneDetectionRate > 0.5 ? 'text-emerald-400' : 'text-amber-400'} />
      <MetricRow label="Succès interception" value={`${(m.interceptionSuccessRate * 100).toFixed(1)}%`}
        color={m.interceptionSuccessRate > 0.6 ? 'text-emerald-400' : 'text-amber-400'} />
      <MetricRow label="Temps moyen interception" value={`${m.avgInterceptionTime.toFixed(1)}s`}
        color={m.avgInterceptionTime < 10 ? 'text-emerald-400' : 'text-amber-400'} />
      <MetricRow label="Précision classification" value={`${(m.classificationAccuracy * 100).toFixed(1)}%`}
        color={m.classificationAccuracy > 0.7 ? 'text-emerald-400' : 'text-amber-400'} />
    </div>
  );
}

function MetricRow({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-gray-500">{label}</span>
      <span className={`font-bold tabular-nums ${color}`}>{value}</span>
    </div>
  );
}

function groupJammingEffects(effects: JammingEffect[]) {
  const groups: { type: string; sensor: string; degradation: number }[] = [];
  const seen = new Set<string>();
  for (const e of effects) {
    const key = `${e.jammingType}-${e.affectedSensor}`;
    if (seen.has(key)) continue;
    seen.add(key);
    groups.push({ type: e.jammingType, sensor: e.affectedSensor, degradation: e.degradationFactor });
  }
  return groups;
}

export default AdvancedPanel;
