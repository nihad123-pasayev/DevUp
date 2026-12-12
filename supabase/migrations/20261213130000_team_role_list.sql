-- Team posts: a longer role list (every DevUp field plus common team roles).
alter table public.team_posts drop constraint if exists team_posts_owner_role_check;
alter table public.team_roles drop constraint if exists team_roles_role_check;
alter table public.team_posts add constraint team_posts_owner_role_check check (owner_role in
  ('Web','Backend','Mobile','Cybersecurity','Data','Artificial Intelligence','DevOps & Cloud',
   'Frontend','Full Stack','UI/UX Design','Graphic Design','QA Testing','Game Development','Project Management'));
alter table public.team_roles add constraint team_roles_role_check check (role in
  ('Web','Backend','Mobile','Cybersecurity','Data','Artificial Intelligence','DevOps & Cloud',
   'Frontend','Full Stack','UI/UX Design','Graphic Design','QA Testing','Game Development','Project Management'));
