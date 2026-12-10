import { areaAbbreviation, areaName, AREAS_AS_THE_AUDIENCE_SEES } from '../stage/directions';

// What stage directions mean, for someone new to theater: up and down, left and right, "strike",
// and a map of the nine areas (the labels on the floor) as the audience sees them.
export function StageWords() {
  return (
    <details className="stage-words">
      <summary>What do upstage and stage left mean?</summary>
      <p>Stage directions are said from the actor's side, facing the audience.</p>
      <ul>
        <li>
          <strong>Downstage</strong> is toward the audience, and <strong>upstage</strong> is away from it.
        </li>
        <li>
          <strong>Stage left</strong> is the actor's left, which is your right as you watch. <strong>Stage right</strong>{' '}
          is your left.
        </li>
        <li>
          <strong>Strike</strong> means take something off the stage.
        </li>
      </ul>
      <div className="area-map" role="group" aria-label="The stage areas, as the audience sees them">
        {AREAS_AS_THE_AUDIENCE_SEES.map((row) => (
          <div key={row.map(areaAbbreviation).join()} className="area-map-row">
            {row.map((area) => (
              <div key={areaAbbreviation(area)} className="area-map-cell">
                <strong>{areaAbbreviation(area)}</strong>
                <span>{areaName(area)}</span>
              </div>
            ))}
          </div>
        ))}
        <p className="area-map-audience">Audience</p>
      </div>
    </details>
  );
}
