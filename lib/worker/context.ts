import { Injectable, Global, Module } from '@nestjs/common';
import { Context } from '@temporalio/activity';
@Injectable()
export class TemporalActivityContext {
  get current() {
    return Context.current();
  }
  get info() {
    return this.current.info;
  }
  get workflowId() {
    return this.info.workflowExecution?.workflowId;
  }
  get runId() {
    return this.info.workflowExecution?.runId;
  }
  get activityId() {
    return this.info.activityId;
  }
  get attempt() {
    return this.info.attempt;
  }
  get heartbeatDetails() {
    return this.info.heartbeatDetails;
  }
  get cancellationSignal() {
    return this.current.cancellationSignal;
  }
  get logger() {
    return this.current.log;
  }
  heartbeat(details?: unknown) {
    this.current.heartbeat(details);
  }
}
@Global()
@Module({
  providers: [TemporalActivityContext],
  exports: [TemporalActivityContext],
})
export class ActivityContextModule {}
