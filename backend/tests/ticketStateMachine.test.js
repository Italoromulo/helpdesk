import { describe, it, expect } from 'vitest';
import {
  canAccessTicket,
  validateTransition,
} from '../src/modules/tickets/ticketStateMachine.js';

const admin = { id: 'admin-1', role: 'ADMIN' };
const employee1 = { id: 'emp-1', role: 'EMPLOYEE' };
const employee2 = { id: 'emp-2', role: 'EMPLOYEE' };
const tech1 = { id: 'tech-1', role: 'TECHNICIAN' };
const tech2 = { id: 'tech-2', role: 'TECHNICIAN' };

describe('ticketStateMachine', () => {
  describe('canAccessTicket', () => {
    it('allows ADMIN to access any ticket', () => {
      expect(
        canAccessTicket(
          { status: 'CLOSED', requesterId: employee1.id, technicianId: tech1.id },
          admin
        )
      ).toBe(true);
      expect(
        canAccessTicket(
          { status: 'OPEN', requesterId: employee2.id, technicianId: null },
          admin
        )
      ).toBe(true);
    });

    it('allows EMPLOYEE to access only their own tickets', () => {
      const ownTicket = { status: 'OPEN', requesterId: employee1.id, technicianId: null };
      const otherTicket = { status: 'OPEN', requesterId: employee2.id, technicianId: null };

      expect(canAccessTicket(ownTicket, employee1)).toBe(true);
      expect(canAccessTicket(otherTicket, employee1)).toBe(false);
    });

    it('allows TECHNICIAN to access assigned tickets or unassigned OPEN tickets only', () => {
      const unassignedOpen = { status: 'OPEN', requesterId: employee1.id, technicianId: null };
      const assignedToTech1 = {
        status: 'IN_PROGRESS',
        requesterId: employee1.id,
        technicianId: tech1.id,
      };
      const assignedToTech2 = {
        status: 'IN_PROGRESS',
        requesterId: employee1.id,
        technicianId: tech2.id,
      };
      const unassignedClosed = { status: 'CANCELLED', requesterId: employee1.id, technicianId: null };

      expect(canAccessTicket(unassignedOpen, tech1)).toBe(true);
      expect(canAccessTicket(assignedToTech1, tech1)).toBe(true);
      expect(canAccessTicket(assignedToTech2, tech1)).toBe(false);
      expect(canAccessTicket(unassignedClosed, tech1)).toBe(false);
    });

    it('returns false for missing user/ticket or unknown role', () => {
      expect(canAccessTicket(null, admin)).toBe(false);
      expect(canAccessTicket({ status: 'OPEN', requesterId: employee1.id }, null)).toBe(false);
      expect(
        canAccessTicket(
          { status: 'OPEN', requesterId: employee1.id, technicianId: null },
          { id: 'x', role: 'GUEST' }
        )
      ).toBe(false);
    });
  });

  describe('validateTransition', () => {
    it('handles OPEN -> IN_PROGRESS for TECHNICIAN (assigned or unassigned) and ADMIN (with technicianId)', () => {
      const unassignedOpen = { status: 'OPEN', requesterId: employee1.id, technicianId: null };
      const assignedOpen = { status: 'OPEN', requesterId: employee1.id, technicianId: tech1.id };

      expect(
        validateTransition({ from: 'OPEN', to: 'IN_PROGRESS', user: tech1, ticket: unassignedOpen })
      ).toEqual({ valid: true });

      expect(
        validateTransition({ from: 'OPEN', to: 'IN_PROGRESS', user: tech1, ticket: assignedOpen })
      ).toEqual({ valid: true });

      expect(
        validateTransition({ from: 'OPEN', to: 'IN_PROGRESS', user: tech2, ticket: assignedOpen }).valid
      ).toBe(false);

      expect(
        validateTransition({ from: 'OPEN', to: 'IN_PROGRESS', user: admin, ticket: assignedOpen })
      ).toEqual({ valid: true });

      expect(
        validateTransition({ from: 'OPEN', to: 'IN_PROGRESS', user: admin, ticket: unassignedOpen }).valid
      ).toBe(false);

      expect(
        validateTransition({ from: 'OPEN', to: 'IN_PROGRESS', user: employee1, ticket: unassignedOpen }).valid
      ).toBe(false);
    });

    it('handles OPEN -> CANCELLED for owning EMPLOYEE and ADMIN', () => {
      const openTicket = { status: 'OPEN', requesterId: employee1.id, technicianId: null };

      expect(
        validateTransition({ from: 'OPEN', to: 'CANCELLED', user: employee1, ticket: openTicket })
      ).toEqual({ valid: true });

      expect(
        validateTransition({ from: 'OPEN', to: 'CANCELLED', user: admin, ticket: openTicket })
      ).toEqual({ valid: true });

      expect(
        validateTransition({ from: 'OPEN', to: 'CANCELLED', user: employee2, ticket: openTicket }).valid
      ).toBe(false);

      expect(
        validateTransition({ from: 'OPEN', to: 'CANCELLED', user: tech1, ticket: openTicket }).valid
      ).toBe(false);
    });

    it('handles IN_PROGRESS -> WAITING_USER and IN_PROGRESS -> RESOLVED for assigned TECHNICIAN and ADMIN', () => {
      const ticket = { status: 'IN_PROGRESS', requesterId: employee1.id, technicianId: tech1.id };

      for (const to of ['WAITING_USER', 'RESOLVED']) {
        expect(validateTransition({ from: 'IN_PROGRESS', to, user: tech1, ticket })).toEqual({
          valid: true,
        });
        expect(validateTransition({ from: 'IN_PROGRESS', to, user: admin, ticket })).toEqual({
          valid: true,
        });
        expect(validateTransition({ from: 'IN_PROGRESS', to, user: tech2, ticket }).valid).toBe(false);
        expect(validateTransition({ from: 'IN_PROGRESS', to, user: employee1, ticket }).valid).toBe(false);
      }
    });

    it('handles WAITING_USER -> IN_PROGRESS and WAITING_USER -> RESOLVED for assigned TECHNICIAN and ADMIN', () => {
      const ticket = { status: 'WAITING_USER', requesterId: employee1.id, technicianId: tech1.id };

      for (const to of ['IN_PROGRESS', 'RESOLVED']) {
        expect(validateTransition({ from: 'WAITING_USER', to, user: tech1, ticket })).toEqual({
          valid: true,
        });
        expect(validateTransition({ from: 'WAITING_USER', to, user: admin, ticket })).toEqual({
          valid: true,
        });
        expect(validateTransition({ from: 'WAITING_USER', to, user: tech2, ticket }).valid).toBe(false);
        expect(validateTransition({ from: 'WAITING_USER', to, user: employee1, ticket }).valid).toBe(false);
      }
    });

    it('handles RESOLVED -> CLOSED and RESOLVED -> IN_PROGRESS for owning EMPLOYEE and ADMIN', () => {
      const ticket = { status: 'RESOLVED', requesterId: employee1.id, technicianId: tech1.id };

      for (const to of ['CLOSED', 'IN_PROGRESS']) {
        expect(validateTransition({ from: 'RESOLVED', to, user: employee1, ticket })).toEqual({
          valid: true,
        });
        expect(validateTransition({ from: 'RESOLVED', to, user: admin, ticket })).toEqual({
          valid: true,
        });
        expect(validateTransition({ from: 'RESOLVED', to, user: employee2, ticket }).valid).toBe(false);
        expect(validateTransition({ from: 'RESOLVED', to, user: tech1, ticket }).valid).toBe(false);
      }
    });

    it('handles CLOSED -> IN_PROGRESS only for ADMIN', () => {
      const ticket = { status: 'CLOSED', requesterId: employee1.id, technicianId: tech1.id };

      expect(
        validateTransition({ from: 'CLOSED', to: 'IN_PROGRESS', user: admin, ticket })
      ).toEqual({ valid: true });

      expect(
        validateTransition({ from: 'CLOSED', to: 'IN_PROGRESS', user: employee1, ticket }).valid
      ).toBe(false);

      expect(
        validateTransition({ from: 'CLOSED', to: 'IN_PROGRESS', user: tech1, ticket }).valid
      ).toBe(false);
    });

    it('rejects disallowed state transitions even for ADMIN', () => {
      const ticket = { status: 'OPEN', requesterId: employee1.id, technicianId: tech1.id };

      expect(
        validateTransition({ from: 'OPEN', to: 'RESOLVED', user: admin, ticket }).valid
      ).toBe(false);
      expect(
        validateTransition({ from: 'OPEN', to: 'CLOSED', user: admin, ticket }).valid
      ).toBe(false);
      expect(
        validateTransition({ from: 'OPEN', to: 'OPEN', user: admin, ticket }).valid
      ).toBe(false);
      expect(
        validateTransition({ from: 'CANCELLED', to: 'OPEN', user: admin, ticket }).valid
      ).toBe(false);
      expect(
        validateTransition({ from: 'CANCELLED', to: 'IN_PROGRESS', user: admin, ticket }).valid
      ).toBe(false);
    });
  });
});
