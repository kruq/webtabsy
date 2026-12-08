import React, { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { MeasurementDefinition } from '../models/Measurement';
import { fetchMeasurementDefinitions } from '../services/measurement.service';

interface MeasurementDefinitionsContextValue {
    /** Definicje posortowane po nazwie. */
    definitions: MeasurementDefinition[];
    definitionById: (id: string | null | undefined) => MeasurementDefinition | undefined;
    /** Po zmianie definicji przez administratora. */
    reload: () => Promise<void>;
}

const fallback: MeasurementDefinitionsContextValue = {
    definitions: [],
    definitionById: () => undefined,
    reload: () => Promise.resolve(),
};

const MeasurementDefinitionsContext = createContext<MeasurementDefinitionsContextValue>(fallback);

export function useMeasurementDefinitions(): MeasurementDefinitionsContextValue {
    return useContext(MeasurementDefinitionsContext);
}

export function byName<T extends { name: string }>(a: T, b: T): number {
    return a.name.localeCompare(b.name, 'pl', { sensitivity: 'base' });
}

/** Wczytuje wspólne definicje pomiarów (raz, i ponownie po zmianach administratora). */
export function MeasurementDefinitionsProvider({ children }: { children: ReactNode }) {
    const [definitions, setDefinitions] = useState<MeasurementDefinition[]>([]);

    const reload = useCallback(async () => {
        try {
            setDefinitions([...(await fetchMeasurementDefinitions())].sort(byName));
        } catch (e) {
            console.error('Nie udało się pobrać definicji pomiarów', e);
        }
    }, []);

    useEffect(() => {
        reload();
    }, [reload]);

    const value = useMemo<MeasurementDefinitionsContextValue>(() => ({
        definitions,
        definitionById: id => definitions.find(d => d.id === id),
        reload,
    }), [definitions, reload]);

    return <MeasurementDefinitionsContext.Provider value={value}>{children}</MeasurementDefinitionsContext.Provider>;
}
