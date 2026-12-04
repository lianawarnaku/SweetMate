-- A stale edit is an application conflict, not a retryable SQL serialization
-- failure. PostgREST can retry 40001 transactions, exhausting the API pool while
-- the unchanged expected version can never succeed.
begin;
do $$
declare definition text; old_clause text := 'using errcode=''40001''';
begin
  definition := pg_get_functiondef('public.mutate_expense(uuid,uuid,text,text,jsonb,bigint)'::regprocedure);
  if position(old_clause in definition) = 0 then
    if position('using errcode=''PT409''' in definition) > 0 then return; end if;
    raise exception 'Unexpected expense version-conflict definition';
  end if;
  if (length(definition)-length(replace(definition,old_clause,'')))/length(old_clause) <> 1 then
    raise exception 'Expected exactly one expense serialization clause';
  end if;
  execute replace(definition,old_clause,'using errcode=''PT409''');
end $$;
notify pgrst, 'reload schema';
commit;
