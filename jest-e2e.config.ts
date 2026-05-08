import type { Config } from 'jest';

const config: Config = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: '.',
  testRegex: '.e2e-spec.ts$',
  transform: { '^.+\\.ts$': 'ts-jest' },
  transformIgnorePatterns: ['node_modules/(?!(uuid)/)'],
  testEnvironment: 'node',
  testTimeout: 30000,
  forceExit: true,
  maxWorkers: 1,
  verbose: true,
};

export default config;
