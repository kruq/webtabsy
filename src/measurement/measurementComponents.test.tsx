import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MeasurementDefinitionsProvider } from '../app/MeasurementDefinitionsContext';
import { MeasurementDefinition } from '../models/Measurement';
import * as service from '../services/measurement.service';
import AddMeasurementPanel from './AddMeasurementPanel';
import MeasurementCard from './MeasurementCard';
import MeasurementDefinitionsAdmin from './MeasurementDefinitionsAdmin';

jest.mock('../services/measurement.service');
const mocked = service as jest.Mocked<typeof service>;

const pressure: MeasurementDefinition = {
    id: 'p',
    name: 'Ciśnienie',
    values: [
        { id: 'sys', name: 'Skurczowe', unit: 'mmHg', kind: 'integer' },
        { id: 'dia', name: 'Rozkurczowe', unit: 'mmHg', kind: 'integer' },
    ],
};
const weight: MeasurementDefinition = { id: 'w', name: 'Waga', values: [{ id: 'kg', unit: 'kg', kind: 'decimal' }] };

function withDefinitions(definitions: MeasurementDefinition[], ui: React.ReactElement) {
    mocked.fetchMeasurementDefinitions.mockResolvedValue(definitions);
    return render(<MeasurementDefinitionsProvider>{ui}</MeasurementDefinitionsProvider>);
}

afterEach(() => jest.resetAllMocks());

describe('MeasurementCard', () => {
    it('saves the entered values once every value is valid', async () => {
        const onSave = jest.fn();
        const due = { measurementId: 'm', slotId: 's', definitionId: 'p', name: 'Ciśnienie', time: '9:00', date: new Date() };
        withDefinitions([pressure], <MeasurementCard measurement={due} onSave={onSave} />);
        // Na karcie tylko nazwa i „Dodaj”; pola są w oknie.
        expect(await screen.findByText('Ciśnienie')).toBeInTheDocument();
        expect(screen.queryByLabelText('Skurczowe (mmHg)')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: /Dodaj pomiar/ }));
        const systolic = await screen.findByLabelText('Skurczowe (mmHg)');
        const save = screen.getByRole('button', { name: 'Zapisz' });

        fireEvent.change(systolic, { target: { value: '120' } });
        expect(save).toBeDisabled();
        fireEvent.change(screen.getByLabelText('Rozkurczowe (mmHg)'), { target: { value: '80,5' } });
        expect(save).toBeDisabled();
        fireEvent.change(screen.getByLabelText('Rozkurczowe (mmHg)'), { target: { value: '80' } });
        fireEvent.click(save);

        expect(onSave).toHaveBeenCalledWith(due, [{ valueId: 'sys', value: 120 }, { valueId: 'dia', value: 80 }], expect.any(Date));
    });
});

describe('AddMeasurementPanel', () => {
    it('is hidden without measurement definitions', async () => {
        withDefinitions([], <AddMeasurementPanel onSave={jest.fn()} />);
        await waitFor(() => expect(mocked.fetchMeasurementDefinitions).toHaveBeenCalled());

        expect(screen.queryByRole('button', { name: 'Inny pomiar' })).toBeNull();
    });

    it('lets the user pick a definition and enter its value', async () => {
        const onSave = jest.fn();
        withDefinitions([weight], <AddMeasurementPanel onSave={onSave} />);

        fireEvent.click(await screen.findByRole('button', { name: 'Inny pomiar' }));
        fireEvent.click(screen.getByRole('button', { name: 'Wybierz' }));
        fireEvent.change(await screen.findByLabelText('Waga (kg)'), { target: { value: '82,5' } });
        fireEvent.click(screen.getByRole('button', { name: 'Zapisz' }));

        await waitFor(() => expect(onSave).toHaveBeenCalledWith(weight, [{ valueId: 'kg', value: 82.5 }], expect.any(Date)));
    });
});

describe('MeasurementDefinitionsAdmin', () => {
    it('asks for value names only when there are at least two values', async () => {
        mocked.createMeasurementDefinition.mockResolvedValue(pressure);
        withDefinitions([], <MeasurementDefinitionsAdmin />);

        fireEvent.click(await screen.findByRole('button', { name: 'Dodaj' }));
        const dialog = await screen.findByRole('dialog');
        expect(within(dialog).queryByLabelText(/Nazwa wartości/)).toBeNull();

        fireEvent.change(within(dialog).getByLabelText('Nazwa pomiaru'), { target: { value: 'Ciśnienie' } });
        fireEvent.click(within(dialog).getByRole('button', { name: 'Dodaj wartość' }));
        const units = within(dialog).getAllByLabelText('Jednostka');
        units.forEach(unit => fireEvent.change(unit, { target: { value: 'mmHg' } }));
        const save = within(dialog).getByRole('button', { name: 'Zapisz' });
        expect(save).toBeDisabled();

        fireEvent.change(within(dialog).getByLabelText('Nazwa wartości 1'), { target: { value: 'Skurczowe' } });
        fireEvent.change(within(dialog).getByLabelText('Nazwa wartości 2'), { target: { value: 'Rozkurczowe' } });
        fireEvent.click(save);

        await waitFor(() => expect(mocked.createMeasurementDefinition).toHaveBeenCalledWith({
            name: 'Ciśnienie',
            values: [
                { id: '', name: 'Skurczowe', unit: 'mmHg', kind: 'decimal' },
                { id: '', name: 'Rozkurczowe', unit: 'mmHg', kind: 'decimal' },
            ],
        }));
    });
});
