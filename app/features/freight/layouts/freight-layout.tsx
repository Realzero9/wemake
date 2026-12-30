import { NavLink, Outlet } from "react-router";
import type { Route } from "./+types/freight-layout";
import { getLoggedInUserId } from "~/features/users/queries";
import { cn } from "~/lib/utils";
import { makeSSRClient } from "~/supa-client";

const menus = [
  { label: "처음", to: "/freight", end: true },
  { label: "운송 적기", to: "/freight/trips/new", end: true },
  { label: "내역", to: "/freight/history", end: false },
];

export const loader = async ({ request }: Route.LoaderArgs) => {
  const { client } = makeSSRClient(request);
  await getLoggedInUserId(client);
};

export default function FreightLayout() {
  return (
    <div lang="ko" className="min-h-screen bg-[#EEF1EF] text-lg text-[#14201A] break-keep">
      <header className="bg-[#0B5F3F] px-5 py-4 text-white">
        <p className="mx-auto max-w-xl text-2xl font-bold">운송장부</p>
      </header>
      <div className="mx-auto max-w-xl px-4 pt-4 pb-28">
        <Outlet />
      </div>
      <nav aria-label="운송장부 메뉴" className="fixed inset-x-0 bottom-0 border-t border-[#C9D2CD] bg-white">
        <div className="mx-auto grid max-w-xl grid-cols-3">
          {menus.map((menu) => (
            <NavLink
              key={menu.to}
              to={menu.to}
              end={menu.end}
              className={({ isActive }) =>
                cn(
                  "flex min-h-[70px] items-center justify-center border-t-4 border-transparent text-lg font-bold text-[#46554D]",
                  isActive && "border-[#0B5F3F] text-[#0B5F3F]"
                )
              }
            >
              {menu.label}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
