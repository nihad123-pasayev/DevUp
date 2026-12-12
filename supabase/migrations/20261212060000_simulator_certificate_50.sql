-- The certificate now needs 50 server-verified tasks (was 20)
do $do$
begin
  execute replace(replace(pg_get_functiondef('public.sim_certificate()'::regprocedure),
    '< 20 then', '< 50 then'), 'You need 20 server-verified', 'You need 50 server-verified');
end $do$;
