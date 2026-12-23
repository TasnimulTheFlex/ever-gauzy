import { of, throwError } from 'rxjs';
import { HttpClient, HttpParams } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { TimesheetService } from './timesheet.service';

/**
 * The API parses at most 20 indexed query values (`ids[0]`…`ids[19]`) into an array; a longer list arrives as an
 * object and the whole delete is refused. Deleting 33 screenshots at once therefore deleted none.
 */
describe('TimesheetService bulk deletes', () => {
	const scope = { organizationId: 'org', tenantId: 'tenant' };
	const idsOf = (count: number) => Array.from({ length: count }, (_, i) => `id-${i}`);
	const http = { delete: jest.fn() };
	let service: TimesheetService;

	beforeEach(() => {
		http.delete.mockReset().mockReturnValue(of(true));
		TestBed.configureTestingModule({ providers: [TimesheetService, { provide: HttpClient, useValue: http }] });
		service = TestBed.inject(TimesheetService);
	});

	/** The ids each request carried, by query key. */
	const sentIds = (key: string): string[][] =>
		http.delete.mock.calls.map(([, { params }]: [string, { params: HttpParams }]) =>
			params
				.keys()
				.filter((name) => name.startsWith(`${key}[`))
				.map((name) => params.get(name))
		);

	it.each([
		[1, [1]],
		[20, [20]],
		[21, [20, 1]],
		[33, [20, 13]]
	])('sends %i time slots in requests of %j', async (count, sizes) => {
		await service.deleteTimeSlots({ ids: idsOf(count), ...scope });

		expect(sentIds('ids').map((ids) => ids.length)).toEqual(sizes);
		expect(sentIds('ids').flat()).toEqual(idsOf(count));
		for (const [, { params }] of http.delete.mock.calls) {
			expect(params.get('organizationId')).toBe('org');
			expect(params.get('tenantId')).toBe('tenant');
		}
	});

	it('sends time logs in requests of at most 20 too', async () => {
		await service.deleteLogs({ logIds: idsOf(33), ...scope });

		expect(sentIds('logIds').map((ids) => ids.length)).toEqual([20, 13]);
	});

	it('stops at the first refused request and reports it', async () => {
		http.delete.mockReturnValueOnce(throwError(() => new Error('refused')));

		await expect(service.deleteTimeSlots({ ids: idsOf(33), ...scope })).rejects.toThrow('refused');
		expect(http.delete).toHaveBeenCalledTimes(1);
	});
});
