import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'migrations');
// Runs the migrations on an in-memory Postgres with stand-ins for Supabase's auth schema, then tries to break the rules.
const P='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',A='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',M='cccccccc-cccc-cccc-cccc-cccccccccccc',V='dddddddd-dddd-dddd-dddd-dddddddddddd',X='eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee',NOBODY='ffffffff-ffff-ffff-ffff-ffffffffffff';
const PROJ='10000000-0000-0000-0000-000000000001', PROJ2='10000000-0000-0000-0000-000000000002';
let pass=0,fail=0;
const db=new PGlite();
async function as(uid){await db.exec('reset role');if(uid){await db.query("select set_config('request.jwt.claim.sub',$1,false)",[uid]);await db.exec('set role authenticated');}else{await db.query("select set_config('request.jwt.claim.sub','',false)");await db.exec('set role anon');}}
async function ok(name,fn){try{await fn();pass++;console.log('  ok  ',name)}catch(e){fail++;console.log('  FAIL',name,'-',e.message)}}
async function rejects(name,sql,params,re){await ok(name,async()=>{let err=null;try{await db.query(sql,params||[])}catch(e){err=e}if(!err)throw new Error('expected an error');if(re&&!re.test(err.message))throw new Error('wrong error: '+err.message)})}
async function zero(name,sql,params){await ok(name,async()=>{const r=await db.query(sql,params||[]);if((r.affectedRows??r.rows.length)!==0)throw new Error('expected 0 rows, got '+(r.affectedRows??r.rows.length))})}
const count=async(sql)=>(await db.query(sql)).rows.length;
(async()=>{
await db.exec(`
create role anon nologin; create role authenticated nologin;
grant usage on schema public to anon, authenticated;
create schema auth; grant usage on schema auth to anon, authenticated;
create table auth.users(id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
grant execute on function auth.uid() to anon, authenticated;
`);
for (const f of ['0001_profiles.sql', '0002_projects.sql', '0001_profiles.sql', '0002_projects.sql']) await db.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
for (const [id,n] of [[P,'Pat Owner'],[A,'Ada Admin'],[M,'Max Member'],[V,'Vi Viewer'],[X,'Xan Other'],[NOBODY,'No Profile']]) await db.query("insert into auth.users(id,email,raw_user_meta_data) values ($1,$2,$3)",[id,n.split(' ')[0].toLowerCase()+'@x.co',JSON.stringify({name:n})]);
await db.exec(`delete from public.profiles where id='${NOBODY}'`);

console.log('\nprojects');
await as(NOBODY);
await rejects('non-staff cannot create a project',`insert into public.pm_projects(id,name,key,owner_id) values ('${PROJ}','Core','CORE','${NOBODY}')`,[],/row-level security|violates foreign key/);
await as(P);
await rejects('key must be 2-8 capitals/digits',`insert into public.pm_projects(name,key,owner_id) values ('x','a','${P}')`,[],/check constraint/);
await ok('create project: owner forced to me, counter 0, I become owner member',async()=>{
  await db.query(`insert into public.pm_projects(id,name,key,owner_id,task_counter) values ('${PROJ}','Core','CORE','${A}',99)`);
  const r=(await db.query(`select owner_id, task_counter from public.pm_projects where id='${PROJ}'`)).rows[0];
  if(r.owner_id!==P||r.task_counter!==0)throw new Error(JSON.stringify(r));
  const m=(await db.query(`select role from public.pm_members where project_id='${PROJ}' and user_id='${P}'`)).rows;
  if(m.length!==1||m[0].role!=='owner')throw new Error('no owner member')});
await as(X);
await ok('stranger cannot see the project',async()=>{if(await count('select * from public.pm_projects'))throw new Error('saw')});
await zero('stranger cannot edit it',`update public.pm_projects set name='hack' where id='${PROJ}'`);

console.log('\ninvites and joining');
let invA,invM,invV;
await as(P);
await ok('owner makes invites',async()=>{
  invA=(await db.query(`insert into public.pm_invites(project_id,role) values ('${PROJ}','admin') returning id`)).rows[0].id;
  invM=(await db.query(`insert into public.pm_invites(project_id,role) values ('${PROJ}','member') returning id`)).rows[0].id;
  invV=(await db.query(`insert into public.pm_invites(project_id,role) values ('${PROJ}','viewer') returning id`)).rows[0].id});
await rejects('cannot invite as owner',`insert into public.pm_invites(project_id,role) values ('${PROJ}','owner')`,[],/check constraint/);
await as(X);
await ok('stranger cannot list invites',async()=>{if(await count('select * from public.pm_invites'))throw new Error('saw')});
await rejects('wrong invite code is refused',`select public.pm_join('${PROJ}','${PROJ2}')`,[],/not found/);
await as(NOBODY);
await rejects('non-staff cannot join',`select public.pm_join('${PROJ}','${invM}')`,[],/Sign in first/);
await as(A); await ok('A joins as admin',async()=>{await db.query(`select public.pm_join('${PROJ}','${invA}')`)});
await as(M); await ok('M joins as member',async()=>{await db.query(`select public.pm_join('${PROJ}','${invM}')`)});
await as(V); await ok('V joins as viewer',async()=>{await db.query(`select public.pm_join('${PROJ}','${invV}')`)});
await as(V); await ok('joining again keeps the role (no upgrade)',async()=>{await db.query(`select public.pm_join('${PROJ}','${invA}')`);const r=(await db.query(`select role from public.pm_members where user_id='${V}'`)).rows[0];if(r.role!=='viewer')throw new Error(r.role)});
await rejects('nobody inserts members directly',`insert into public.pm_members(project_id,user_id,role) values ('${PROJ}','${X}','admin')`,[],/permission denied/);
await as(P); await ok('owner turns off an invite',async()=>{await db.query(`update public.pm_invites set active=false where id='${invV}'`)});
await as(X); await rejects('deactivated invite refused',`select public.pm_join('${PROJ}','${invV}')`,[],/deactivated/);

console.log('\nmembers');
await as(M); await zero('member cannot change roles',`update public.pm_members set role='admin' where user_id='${V}'`);
await as(A);
await ok('admin changes a viewer to member',async()=>{await db.query(`update public.pm_members set role='member' where user_id='${V}'`);await db.query(`update public.pm_members set role='viewer' where user_id='${V}'`)});
await zero('admin cannot touch the owner',`update public.pm_members set role='member' where user_id='${P}'`);
await rejects('nobody can make a second owner',`update public.pm_members set role='owner' where user_id='${V}'`,[],/one owner/);
await zero('admin cannot remove the owner',`delete from public.pm_members where user_id='${P}'`);
await as(V); await ok('viewer can read members',async()=>{if((await count('select * from public.pm_members'))!==4)throw new Error('rows')});

console.log('\nsprints');
let sp;
await as(V); await rejects('viewer cannot add a sprint',`insert into public.pm_sprints(project_id,name,start_date,end_date) values ('${PROJ}','S1','2026-01-01','2026-01-14')`,[],/row-level security/);
await as(M);
await ok('member adds a sprint (author forced)',async()=>{const r=(await db.query(`insert into public.pm_sprints(project_id,name,start_date,end_date,created_by) values ('${PROJ}','S1','2026-01-01','2026-01-14','${P}') returning id, created_by`)).rows[0];sp=r.id;if(r.created_by!==M)throw new Error('author')});
await rejects('end before start refused',`update public.pm_sprints set end_date='2025-01-01' where id='${sp}'`,[],/check constraint/);
await ok('member completes the sprint',async()=>{await db.query(`update public.pm_sprints set status='completed' where id='${sp}'`)});
await rejects('member cannot edit a completed sprint',`update public.pm_sprints set name='x' where id='${sp}'`,[],/Only an admin/);
await as(A); await ok('admin can reopen it',async()=>{await db.query(`update public.pm_sprints set status='active' where id='${sp}'`)});
await as(M); await zero('member cannot delete a sprint',`delete from public.pm_sprints where id='${sp}'`);

console.log('\ntasks');
let t1,t2,t3;
await as(V); await rejects('viewer cannot add a task',`insert into public.pm_tasks(project_id,title) values ('${PROJ}','x')`,[],/row-level security/);
await as(M);
await ok('member adds tasks: database numbers them, author forced',async()=>{
  const r1=(await db.query(`insert into public.pm_tasks(project_id,title,issue_key,created_by,sprint_id) values ('${PROJ}','First','HACK-9','${P}','${sp}') returning id, issue_key, created_by`)).rows[0];
  t1=r1.id; if(r1.issue_key!=='CORE-1'||r1.created_by!==M)throw new Error(JSON.stringify(r1));
  t2=(await db.query(`insert into public.pm_tasks(project_id,title) values ('${PROJ}','Second') returning id, issue_key`)).rows[0];
  if(t2.issue_key!=='CORE-2')throw new Error(t2.issue_key); t2=t2.id});
await as(A); await ok('admin adds a task: next number',async()=>{const r=(await db.query(`insert into public.pm_tasks(project_id,title) values ('${PROJ}','Third') returning id, issue_key`)).rows[0];t3=r.id;if(r.issue_key!=='CORE-3')throw new Error(r.issue_key)});
await as(M);
await zero('a member cannot edit the project (so not the counter either)',`update public.pm_projects set task_counter=0 where id='${PROJ}'`);
await as(A); await ok('even an admin cannot set the counter',async()=>{await db.query(`update public.pm_projects set task_counter=0, name='Core v2' where id='${PROJ}'`)});
await ok('counter unchanged by those attempts',async()=>{const c=(await db.query(`select task_counter from public.pm_projects where id='${PROJ}'`)).rows[0].task_counter;if(c!==3)throw new Error('counter '+c)});
await as(M);
await rejects('assignee must be a project member',`update public.pm_tasks set assignee_id='${X}' where id='${t1}'`,[],/member of the project/);
await ok('assign to a member',async()=>{await db.query(`update public.pm_tasks set assignee_id='${V}', status='in_progress' where id='${t1}'`)});
await rejects('sprint from another project refused',`update public.pm_tasks set sprint_id='${PROJ2}' where id='${t1}'`,[],/another project|violates foreign key/);
await rejects('too many labels refused',`update public.pm_tasks set labels=array['a','b','c','d','e','f','g'] where id='${t1}'`,[],/check constraint/);
await ok('issue key and author cannot be rewritten',async()=>{const r=(await db.query(`update public.pm_tasks set issue_key='X-1', created_by='${P}' where id='${t1}' returning issue_key, created_by`)).rows[0];if(r.issue_key!=='CORE-1'||r.created_by!==M)throw new Error('changed')});
await ok('member can move a colleague\'s task',async()=>{await db.query(`update public.pm_tasks set status='in_review', sort_order=5 where id='${t3}'`)});
await rejects('member cannot rewrite a colleague\'s title',`update public.pm_tasks set title='mine' where id='${t3}'`,[],/author or an admin/);
await as(A); await ok('admin can edit any title',async()=>{await db.query(`update public.pm_tasks set title='Third!' where id='${t1}'`)});
await as(V); await zero('viewer cannot move a task',`update public.pm_tasks set status='done' where id='${t1}'`);
await as(M); await zero('member cannot delete a colleague\'s task',`delete from public.pm_tasks where id='${t3}'`);
await ok('member deletes own task',async()=>{await db.query(`delete from public.pm_tasks where id='${t2}'`)});
await as(X); await ok('stranger sees no tasks',async()=>{if(await count('select * from public.pm_tasks'))throw new Error('saw')});

console.log('\nsubtasks and comments');
let c1;
await as(M);
await ok('member adds subtask and comment',async()=>{
  await db.query(`insert into public.pm_subtasks(task_id,project_id,title) values ('${t1}','${PROJ}','Do it')`);
  c1=(await db.query(`insert into public.pm_comments(task_id,project_id,body,author_id) values ('${t1}','${PROJ}','Looks good','${P}') returning id, author_id`)).rows[0];
  if(c1.author_id!==M)throw new Error('author spoofed'); c1=c1.id});
await rejects('subtask must match the task\'s project',`insert into public.pm_subtasks(task_id,project_id,title) values ('${t1}','${PROJ2}','x')`,[],/another project|row-level security|violates foreign key/);
await as(V); await rejects('viewer cannot comment',`insert into public.pm_comments(task_id,project_id,body) values ('${t1}','${PROJ}','hi')`,[],/row-level security/);
await ok('viewer can read comments',async()=>{if((await count('select * from public.pm_comments'))!==1)throw new Error('rows')});
await as(M); await rejects('comments cannot be edited',`update public.pm_comments set body='changed' where id='${c1}'`,[],/permission denied/);
await as(A); await ok('admin can delete a comment',async()=>{await db.query(`delete from public.pm_comments where id='${c1}'`)});

console.log('\nleaving and deleting');
await as(M); await ok('member can leave',async()=>{await db.query(`delete from public.pm_members where user_id='${M}'`)});
await ok('left member no longer sees the project',async()=>{if(await count('select * from public.pm_projects'))throw new Error('still sees')});
await as(A); await zero('admin cannot delete the project',`delete from public.pm_projects where id='${PROJ}'`);
await as(P); await ok('owner deletes the project and everything in it',async()=>{await db.query(`delete from public.pm_projects where id='${PROJ}'`);await as(P);const n=(await db.query('select (select count(*) from public.pm_tasks) a')).rows[0].a;if(Number(n)!==0)throw new Error('tasks left')});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail?1:0);
})();
