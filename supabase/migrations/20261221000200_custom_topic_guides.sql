-- Stage 2.1: study guides for custom learning topics.
-- Roadmap (seeded) topics use the guides bundled with the app; a custom topic
-- stores the user's own guide here: objectives, concepts, resources,
-- exercises, interview questions, outcome and completion criteria.

alter table public.learning_topics
  add column if not exists guide jsonb;

alter table public.learning_topics
  add constraint learning_topics_guide_shape check (
    guide is null
    or (
      jsonb_typeof(guide) = 'object'
      and jsonb_typeof(guide -> 'objectives') = 'array'
      and jsonb_array_length(guide -> 'objectives') > 0
      and jsonb_typeof(guide -> 'completionCriteria') = 'array'
      and jsonb_array_length(guide -> 'completionCriteria') > 0
      and pg_column_size(guide) <= 32768
    )
  );

comment on column public.learning_topics.guide is
  'User-written study guide for custom topics (null for roadmap topics, which use the bundled guides).';
