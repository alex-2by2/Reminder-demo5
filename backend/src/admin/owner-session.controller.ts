import { Body, Controller, Get, Logger, Post, Req, Res, UnauthorizedException, ForbiddenException } from '@nestjs/common';
import type { Request, Response } from 'express';
import { OwnerSessionService } from './owner-session.service';
import { AdminService } from './admin.service';

@Controller('owner-session')
export class OwnerSessionController {
  private readonly logger = new Logger(OwnerSessionController.name);

  constructor(
    private readonly sessions: OwnerSessionService,
    private readonly admin: AdminService,
  ) {}

  private async recordActivity(ownerId: string, action: string): Promise<void> {
    try {
      await this.admin.recordOwnerActivity(ownerId, action);
    } catch (error) {
      // Audit storage outages must not strand a newly-created or revoked session.
      this.logger.error('Owner session audit record could not be persisted.', error instanceof Error ? error.stack : undefined);
    }
  }

  private sameOrigin(request: Request): void {
    const origin = request.header('origin');
    const expected = new URL(process.env.RENDER_EXTERNAL_URL || 'http://localhost:3001').origin;
    if (origin !== expected || request.header('x-owner-action') !== '1') {
      throw new ForbiddenException('Invalid request origin.');
    }
  }

  @Post('login')
  async login(@Req() req: Request, @Res({ passthrough: true }) res: Response,
    @Body() body: { id?: unknown; password?: unknown }) {
    this.sameOrigin(req);
    const result = await this.sessions.login(body?.id, body?.password, res);
    await this.recordActivity(result.ownerId, 'owner_login_succeeded');
    return result;
  }

  @Get('me')
  async me(@Req() req: Request) {
    const session = await this.sessions.getSession(req);
    if (!session) throw new UnauthorizedException('Owner session required.');
    return { access: 'owner', ownerId: session.ownerId };
  }

  @Post('logout')
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    this.sameOrigin(req);
    let session: Awaited<ReturnType<OwnerSessionService['getSession']>> = null;
    try {
      session = await this.sessions.getSession(req);
    } catch (error) {
      // Session lookup is only needed for audit attribution; still attempt revocation.
      this.logger.error('Owner session lookup failed during logout.', error instanceof Error ? error.stack : undefined);
    }
    await this.sessions.logout(req, res);
    if (session?.ownerId) await this.recordActivity(session.ownerId, 'owner_logout_succeeded');
    return { ok: true };
  }
}
