import { execFileSync } from 'node:child_process';
import { mkdtempSync, cpSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
const run = (args, cwd=process.cwd()) => execFileSync('git', args, {cwd, stdio:'inherit'});
const remote = execFileSync('git',['remote','get-url','origin'],{encoding:'utf8'}).trim();
const name = execFileSync('git',['config','user.name'],{encoding:'utf8'}).trim();
const email = execFileSync('git',['config','user.email'],{encoding:'utf8'}).trim();
const dir = mkdtempSync(join(tmpdir(),'lumi-pages-'));
try {
  run(['init','-b','gh-pages'],dir); run(['config','user.name',name],dir); run(['config','user.email',email],dir);
  const existing = execFileSync('git',['ls-remote','--heads',remote,'refs/heads/gh-pages'],{encoding:'utf8'}).trim();
  if (existing) { run(['fetch',remote,'gh-pages'],dir); run(['reset','--hard','FETCH_HEAD'],dir); run(['rm','-r','--ignore-unmatch','.'],dir); }
  cpSync(resolve('dist'),dir,{recursive:true}); writeFileSync(join(dir,'.nojekyll'),'');
  run(['add','.'],dir); run(['commit','--allow-empty','-m','Publish Lumi'],dir);
  run(['push',remote,'gh-pages:gh-pages'],dir);
} finally { rmSync(dir,{recursive:true,force:true}); }
