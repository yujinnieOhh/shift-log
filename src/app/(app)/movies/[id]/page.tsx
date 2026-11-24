import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { listEntriesByMovie } from "@/lib/db/entries";
import { getMovie, listMovies } from "@/lib/db/movies";
import { today } from "@/lib/date";
import { MovieBoard } from "@/components/movie/MovieBoard";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 영화 한 편의 기록 모아보기. 주소: /movies/<영화 id> */
export default async function MoviePage({ params }: PageProps<"/movies/[id]">) {
  const { id } = await params;
  // id 모양이 아니면 DB 에 묻지 않고 바로 "없는 페이지"
  if (!UUID.test(id)) notFound();

  const supabase = await createClient();
  const [movie, entries, movies] = await Promise.all([
    getMovie(supabase, id),
    listEntriesByMovie(supabase, id),
    listMovies(supabase),
  ]);
  if (!movie) notFound();

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-6 py-8">
      {/* key: 다른 영화로 넘어가면 화면 상태를 새로 만든다 */}
      <MovieBoard key={movie.id} movie={movie} initialEntries={entries} initialMovies={movies} today={today()} />
    </main>
  );
}
