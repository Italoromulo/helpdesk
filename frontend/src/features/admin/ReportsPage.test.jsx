import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ReportsPage from './ReportsPage.jsx';

const mockGet = vi.fn();
const mockDownloadFile = vi.fn();

vi.mock('../../api/client.js', () => ({
  apiClient: {
    get: (...args) => mockGet(...args),
    downloadFile: (...args) => mockDownloadFile(...args),
  },
}));

vi.mock('recharts', async () => {
  const actual = await vi.importActual('recharts');
  return {
    ...actual,
    ResponsiveContainer: ({ children }) => (
      <div style={{ width: 500, height: 256 }}>{children}</div>
    ),
  };
});

describe('ReportsPage', () => {
  beforeEach(() => {
    mockGet.mockReset();
    mockDownloadFile.mockReset();
    mockDownloadFile.mockResolvedValue();

    mockGet.mockImplementation((path) => {
      if (path.startsWith('/reports')) {
        return Promise.resolve({
          data: {
            summary: {
              totalTickets: 12,
              resolvedTickets: 9,
              avgFirstResponseHours: 0.75,
              avgResolutionHours: 4.5,
              slaComplianceRate: 91.67,
              slaWithinTarget: 11,
              slaBreached: 1,
              avgCsatScore: 4.6,
              totalRatings: 5,
            },
            byCategory: [{ categoryId: 'c1', categoryName: 'Hardware', count: 12 }],
            byDepartment: [{ departmentId: 'd1', departmentName: 'Financeiro', count: 12 }],
            byTechnician: [],
            timeline: [{ date: '2026-12-09', created: 12, resolved: 9 }],
            tickets: [
              {
                id: 't-1',
                protocol: 'SD-2026-00012',
                title: 'Erro no ERP',
                status: 'RESOLVED',
                priority: 'HIGH',
                slaStatus: 'MET',
                categoryName: 'Hardware',
                departmentName: 'Financeiro',
                requesterName: 'Ana',
                technicianName: 'Carlos',
                createdAt: '2026-12-09T10:00:00.000Z',
              },
            ],
          },
        });
      }
      return Promise.resolve({ data: [] });
    });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('renders summary metrics, department volume, ticket rows, and triggers CSV/XLSX downloads', async () => {
    render(
      <MemoryRouter>
        <ReportsPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('SD-2026-00012')).toBeInTheDocument();
    expect(screen.getByText('91.67%')).toBeInTheDocument();
    expect(screen.getByText('12 (100%)')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /exportar csv/i }));
    await waitFor(() => {
      expect(mockDownloadFile).toHaveBeenCalledWith(
        expect.stringContaining('/reports/export?format=csv'),
        expect.stringContaining('.csv')
      );
    });

    fireEvent.click(screen.getByRole('button', { name: /exportar xlsx/i }));
    await waitFor(() => {
      expect(mockDownloadFile).toHaveBeenCalledWith(
        expect.stringContaining('/reports/export?format=xlsx'),
        expect.stringContaining('.xlsx')
      );
    });
  });
});
