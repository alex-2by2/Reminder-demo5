import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Logger,
  Param,
  Patch,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { OwnerRequest } from './owner-authentication.guard';
import { OwnerAuthenticationGuard } from './owner-authentication.guard';
import { AdminService } from './admin.service';
import { OwnerGuard } from './owner.guard';

@Controller('admin')
@UseGuards(OwnerAuthenticationGuard, OwnerGuard)
export class AdminController {
  private readonly logger = new Logger(AdminController.name);

  constructor(private readonly admin: AdminService) {}

  private actorId(request: OwnerRequest): string {
    const actorId = request.ownerSession?.ownerId;
    if (!actorId) throw new UnauthorizedException('Owner ID session is missing.');
    return actorId;
  }

  @Get('access')
  getAccess(@Req() request: OwnerRequest) {
    return { access: 'owner', uid: this.actorId(request) };
  }

  @Get('overview')
  getOverview() {
    return this.admin.getOverview();
  }

  @Get('users')
  listUsers(@Query('limit') limit?: string, @Query('pageToken') pageToken?: string) {
    return this.admin.listUsers(limit, pageToken);
  }

  @Patch('users/:uid')
  async setUserDisabled(
    @Param('uid') uid: string,
    @Body() body: { disabled?: unknown },
    @Req() request: OwnerRequest,
  ) {
    if (typeof body?.disabled !== 'boolean') {
      throw new BadRequestException("Expected a boolean 'disabled' value.");
    }
    const ownerId = this.actorId(request);
    await this.admin.recordOwnerActivity(
      ownerId,
      body.disabled ? 'user_disable_attempted' : 'user_enable_attempted',
      uid,
    );
    const result = await this.admin.setUserDisabled(uid, body.disabled, ownerId);
    try {
      await this.admin.recordOwnerActivity(
        ownerId,
        body.disabled ? 'user_disable_succeeded' : 'user_enable_succeeded',
        uid,
      );
    } catch (error) {
      this.logger.error('Owner access-change success audit record could not be persisted.', error instanceof Error ? error.stack : undefined);
    }
    return result;
  }

  @Get('activity')
  listOwnerActivity(@Query('limit') limit?: string, @Query('cursor') cursor?: string) {
    return this.admin.listOwnerActivity(limit, cursor);
  }

  @Get('crash-reports')
  listCrashReports(@Query('limit') limit?: string, @Query('cursor') cursor?: string) {
    return this.admin.listCrashReports(limit, cursor);
  }

  @Get('referrals')
  listReferrals(@Query('limit') limit?: string) {
    return this.admin.listReferrals(limit);
  }
}
