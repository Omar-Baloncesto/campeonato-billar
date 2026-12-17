'use client';
import { stageStyle } from '../lib/stageColors';

import type { GroupData } from '../data/types';


const GROUP_LETTERS = [
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K',
];

function PlayerRow({
  position,
  name,
  isQualified,
}: {
  position: number;
  name: string;
  isQualified: boolean;
}) {
  return (
    <div
      className={`flex items-center gap-3 px-3 py-2.5 ${
        position < 4 ? 'border-b border-white/5' : ''
      }`}
    >
      {/* Position number */}
      <div
        className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-black shrink-0 ${
          isQualified
            ? 'bg-emerald-500/20 text-emerald-400 ring-1 ring-emerald-500/30'
            : 'bg-white/5 text-text-muted'
        }`}
      >
        {position}
      </div>

      {/* Player name */}
      <div className="flex-1 min-w-0">
        <div
          className={`text-sm font-semibold phase-team ${
            isQualified ? 'text-text-primary' : 'text-text-muted'
          }`}
        >
          {name}
        </div>
      </div>
    </div>
  );
}

function GroupCard({ group, index, pairs }: { group: GroupData; index: number; pairs: boolean }) {
  const letter = GROUP_LETTERS[index] || String(group.number);

  return (
    <div className="phase phase-card rounded-xl overflow-hidden" style={stageStyle(group.number)}>
      {/* Group header */}
      <div
        className="px-4 py-2.5 flex items-center gap-3"
        style={{borderBottom:'1px solid var(--phase-line)'}}
      >
        <div className="phase-tag w-8 h-8">
          <span className="text-lg font-black phase-title">{letter}</span>
        </div>
        <div>
          <span className="text-xs font-bold text-text-primary tracking-wider uppercase">
            Grupo {group.number}
          </span>
          <span className="text-[10px] text-text-muted ml-2">
            {group.standings.length} {pairs?'parejas':'jugadores'}
          </span>
        </div>
      </div>

      {/* Players */}
      <div
        style={{
          background: 'var(--color-bg-secondary)',
        }}
      >
        {group.standings
          .sort((a, b) => a.groupOrder - b.groupOrder)
          .map((standing) => (
            <PlayerRow
              key={standing.player}
              position={standing.groupOrder}
              name={standing.player}
              isQualified={!standing.reason && standing.groupOrder <= 2}
            />
          ))}
      </div>
    </div>
  );
}

export default function CuadroPrincipal({ groups, pairs }: { groups: GroupData[]; pairs: boolean }) {
  return (
    <div>
      <div className="text-center mb-6">
        <h3 className="text-lg font-black tracking-[0.2em] text-text-primary uppercase">
          Cuadro Principal
        </h3>
        <p className="text-[11px] text-text-muted mt-1">
          {groups.length} grupos · {groups.reduce((sum, g) => sum + g.standings.length, 0)} {pairs?'parejas':'jugadores'}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 stagger-children">
        {groups.map((group, i) => (
          <GroupCard key={group.number} group={group} index={i} pairs={pairs} />
        ))}
      </div>
    </div>
  );
}
