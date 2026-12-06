// LINK-1 story 06 — the line a map delete confirm adds when other maps link to the map. Deleting the map removes
// those links (decision L-1), so the person is told which maps lose one before they press Delete. Reads the same
// server answer as the cell badges (GET journey_map/{id}/links -> linked_from). Shows nothing while loading, when
// nothing links here, or if the read fails (the server still names any blocker if it refuses the delete).
import {useEffect, useState} from 'react';
import {getMapLinks} from '../xano';
import {mapDeleteLinkWarning} from './linkBadges';

export default function MapDeleteLinkNote({mapId, className}: {mapId: number; className?: string}) {
  const [text, setText] = useState('');
  useEffect(() => {
    let live = true;
    setText('');
    getMapLinks(mapId)
      .then((answer) => {
        if (!live) return;
        const titles = (answer.linked_from ?? []).map((e) => e.source_map_title ?? '');
        const unique = Array.from(new Set(titles.filter((t) => t.trim().length > 0)));
        const uniqueMaps = new Set((answer.linked_from ?? []).map((e) => e.source_map_id)).size;
        // linked_from_total counts LINKS (one map can have several), so it is never shown as a number of maps.
        setText(mapDeleteLinkWarning(unique, uniqueMaps, Boolean(answer.linked_from_truncated)));
      })
      .catch(() => {
        if (live) setText('');
      });
    return () => {
      live = false;
    };
  }, [mapId]);
  if (!text) return null;
  return (
    <p data-testid="map-delete-link-note" className={className ?? 'text-amber-700 mb-3'}>
      {text}
    </p>
  );
}
