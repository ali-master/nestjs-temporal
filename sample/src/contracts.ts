export type Hello = (name: string) => Promise<string>;

export interface GreetingActivities {
  greet(name: string): Promise<string>;
}
