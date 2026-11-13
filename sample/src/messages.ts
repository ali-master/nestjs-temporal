import { defineQuery, defineSignal, defineUpdate } from '@temporalio/workflow';
export const status = defineQuery<string>('status');
export const decide = defineUpdate<string, [string]>('decide');
export const approve = defineSignal('approve');
