import { prisma } from '../../config/prisma.js';
import { AppError } from '../../errors/AppError.js';
import { storageService } from '../../services/storage.service.js';
import { canInteractWithTicket } from '../comments/comments.service.js';
import { canAccessTicket } from '../tickets/ticketStateMachine.js';
import { validateUploadedFiles } from './attachments.validation.js';

export const attachmentsService = {
  /**
   * Validate and store up to 5 attachments on a ticket, recording TicketHistory.
   * Does not alter ticket status.
   * @param {string} ticketId
   * @param {Express.Multer.File[]} files
   * @param {{ id: string, role: string }} user
   */
  async upload(ticketId, files, user) {
    const ticket = await prisma.ticket.findUnique({
      where: { id: ticketId },
      select: {
        id: true,
        status: true,
        requesterId: true,
        technicianId: true,
      },
    });

    if (!ticket) {
      throw new AppError('Ticket not found', 404, 'TICKET_NOT_FOUND');
    }

    if (!canInteractWithTicket(ticket, user)) {
      throw new AppError(
        user.role === 'TECHNICIAN'
          ? 'Technician must be assigned to this ticket before uploading attachments'
          : 'Access denied',
        403,
        'FORBIDDEN'
      );
    }

    if (ticket.status === 'CLOSED' || ticket.status === 'CANCELLED') {
      throw new AppError(
        `Cannot upload attachments to a ${ticket.status.toLowerCase()} ticket`,
        400,
        'TICKET_INTERACTION_BLOCKED'
      );
    }

    validateUploadedFiles(files);

    const savedFiles = [];
    try {
      for (const file of files) {
        const stored = await storageService.save({
          buffer: file.buffer,
          originalName: file.originalname,
          mimeType: file.mimetype,
        });
        savedFiles.push({
          originalName: file.originalname,
          mimeType: file.mimetype,
          sizeBytes: file.size,
          storedName: stored.storedName,
          storageKey: stored.storageKey,
        });
      }

      const createdAttachments = await prisma.$transaction(async (tx) => {
        const records = [];
        for (const item of savedFiles) {
          const attachment = await tx.ticketAttachment.create({
            data: {
              ticketId: ticket.id,
              uploadedById: user.id,
              originalName: item.originalName,
              storedName: item.storedName,
              mimeType: item.mimeType,
              sizeBytes: item.sizeBytes,
              storageKey: item.storageKey,
            },
            include: {
              uploadedBy: {
                select: {
                  id: true,
                  name: true,
                  email: true,
                },
              },
            },
          });
          records.push(attachment);
        }

        await tx.ticketHistory.create({
          data: {
            ticketId: ticket.id,
            actorId: user.id,
            action: 'ATTACHMENT_ADDED',
            metadata: {
              attachmentIds: records.map((r) => r.id),
              fileNames: records.map((r) => r.originalName),
            },
          },
        });

        return records;
      });

      return createdAttachments;
    } catch (err) {
      await Promise.all(
        savedFiles.map((item) => storageService.remove(item.storageKey).catch(() => {}))
      );
      throw err;
    }
  },

  /**
   * Authorize and open a read stream for a protected attachment download.
   * @param {string} attachmentId
   * @param {{ id: string, role: string }} user
   */
  async download(attachmentId, user) {
    const attachment = await prisma.ticketAttachment.findUnique({
      where: { id: attachmentId },
      include: {
        ticket: {
          select: {
            id: true,
            status: true,
            requesterId: true,
            technicianId: true,
          },
        },
      },
    });

    if (!attachment) {
      throw new AppError('Attachment not found', 404, 'ATTACHMENT_NOT_FOUND');
    }

    if (!canAccessTicket(attachment.ticket, user)) {
      throw new AppError('Access denied', 403, 'FORBIDDEN');
    }

    const fileExists = await storageService.exists(attachment.storageKey);
    if (!fileExists) {
      throw new AppError('Attachment file not found on storage', 404, 'ATTACHMENT_FILE_MISSING');
    }

    const stream = storageService.getStream(attachment.storageKey);
    return { attachment, stream };
  },
};

export default attachmentsService;
