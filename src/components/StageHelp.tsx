import { EXAMPLE_COMMANDS, HELP_TEXT } from '../stage/commands';
import { areaAbbreviation, areaName, AREAS_AS_THE_AUDIENCE_SEES } from '../stage/directions';

// Every example the app already gives: the starters, then the ones quoted in its help reply. One
// click runs an example, so "clear the stage" is left out of the list.
const EXAMPLES = [
  ...new Set([...EXAMPLE_COMMANDS, ...[...HELP_TEXT.matchAll(/"([^"]+)"/g)].map((match) => match[1])]),
].filter((example) => example !== 'clear the stage');

interface StageHelpProps {
  // Runs an example, just as if it had been typed.
  onRun: (command: string) => void;
}

// The help sheet behind the ? icon: what stage directions mean, a map of the nine areas (the
// labels on the floor) as the audience sees them, how to work the stage, and things to type.
export function StageHelp({ onRun }: StageHelpProps) {
  return (
    <div className="stage-help">
      <section>
        <p className="menu-title">Stage directions</p>
        <p className="help-text">Said from the actor&rsquo;s side, facing the audience.</p>
        <ul className="help-list">
          <li>
            <strong>Downstage</strong> is toward the audience; <strong>upstage</strong> is away from it.
          </li>
          <li>
            <strong>Stage left</strong> is the actor&rsquo;s left, your right as you watch. <strong>Stage right</strong> is
            your left.
          </li>
          <li>
            <strong>Center stage</strong> is the middle. <strong>Strike</strong> means take something off the stage.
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
      </section>

      <section>
        <p className="menu-title">On the stage</p>
        <ul className="help-list">
          <li>Drag a prop to move it.</li>
          <li>Shift-click to pick several.</li>
          <li>Drag the stage to orbit; scroll to zoom.</li>
          <li>N hides the controls; ⌘Z undoes.</li>
        </ul>
      </section>

      <section>
        <p className="menu-title">Things to type</p>
        <ul className="help-examples">
          {EXAMPLES.map((example) => (
            <li key={example}>
              <button type="button" className="help-example" title="Try it" onClick={() => onRun(example)}>
                {example}
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
