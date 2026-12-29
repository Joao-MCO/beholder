import type { Tracking } from '../shared/types';

export function Trackings({ items = [] }: { items?: Tracking[] }) {
    if (!items.length) return null;
    return (
        <ul className="trackings">
            {items.map((tracking, index) => (
                <li key={index}>
                    <strong>{tracking.category || '(sem categoria)'}</strong>
                    <span>{tracking.action}</span>
                    {Object.entries(tracking.extras).map(([key, value]) => (
                        <small key={key}>
                            {key}: {value}
                        </small>
                    ))}
                </li>
            ))}
        </ul>
    );
}
