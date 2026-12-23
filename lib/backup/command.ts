import { spawn } from 'node:child_process';

// Outils externes des sauvegardes (roadmap V2 P6.17) : secrets par l'environnement du fils, jamais en argument (visible dans ps).

export interface CommandResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

/** Sorties gardées en mémoire au plus : assez pour un diagnostic, sans risque de saturer pour un gros listing. */
const MAX_OUTPUT = 256 * 1024;

export function runCommand(
  command: string,
  args: string[],
  options: { env: Record<string, string>; stdin?: string; timeoutMs?: number }
): Promise<CommandResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      // Environnement réduit : le fils ne reçoit pas les clés du service (Supabase, Elasticsearch) dont il n'a pas besoin.
      env: { PATH: process.env.PATH ?? '/usr/local/bin:/usr/bin:/bin', HOME: process.env.HOME ?? '/root', ...options.env } as unknown as NodeJS.ProcessEnv,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk: Buffer) => {
      if (stdout.length < MAX_OUTPUT) stdout += chunk.toString('utf-8');
    });
    child.stderr.on('data', (chunk: Buffer) => {
      stderr = (stderr + chunk.toString('utf-8')).slice(-MAX_OUTPUT);
    });
    const timer = options.timeoutMs ? setTimeout(() => child.kill('SIGTERM'), options.timeoutMs) : undefined;
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ exitCode: code ?? -1, stdout, stderr });
    });
    child.stdin.end(options.stdin ?? '');
  });
}
