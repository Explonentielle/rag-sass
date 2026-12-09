-- ============================================================================
-- Type de corpus (roadmap V2 P6.1) : choisi à la création, il décide de ce
-- que la page du corpus affiche (catalogue, pages web, documents,
-- enregistrements vocaux, connecteurs...). Indépendant de `use_case`, qui
-- reste la visibilité (widget public ou corpus privé). `extra_sections` :
-- sections affichées en plus de celles du type (création assistée par l'IA,
-- P6.3). Corpus existants : type déduit de leur `use_case`, et « catalogue »
-- pour tout corpus qui contient des produits importés. Idempotente.
-- ============================================================================

alter table chatbots add column if not exists corpus_type text
  check (corpus_type in ('catalogue', 'site', 'equipe', 'analyse'));
alter table chatbots add column if not exists extra_sections text[] not null default '{}';

update chatbots set corpus_type = case
    when use_case = 'paperwork_digitizer' then 'analyse'
    when use_case = 'second_cerveau' then 'equipe'
    else 'site'
  end
where corpus_type is null;

update chatbots c set corpus_type = 'catalogue'
where c.corpus_type in ('site', 'equipe')
  and exists (select 1 from documents d where d.chatbot_id = c.id and d.source_provider = 'catalog');
