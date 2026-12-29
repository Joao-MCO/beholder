interface Props {
    hours: number;
    onChange: (hours: number) => void;
}

export function DurationSelect({ hours, onChange }: Props) {
    return (
        <label>
            Desligar depois de
            <select value={hours} onChange={(event) => onChange(Number(event.target.value))}>
                <option value={1}>1 hora</option>
                <option value={4}>4 horas</option>
                <option value={8}>8 horas</option>
                <option value={24}>24 horas</option>
                <option value={0}>Sem prazo</option>
            </select>
        </label>
    );
}
