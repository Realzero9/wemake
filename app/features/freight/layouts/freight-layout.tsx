import { Link, NavLink, Outlet } from "react-router";
import type { Route } from "./+types/freight-layout";
import { getLoggedInUserId } from "~/features/users/queries";
import { cn } from "~/lib/utils";
import { makeSSRClient } from "~/supa-client";

const menus = [
  { label: "처음", to: "/freight", end: true },
  { label: "운송", to: "/freight/trips/new", end: true },
  { label: "입금", to: "/freight/payments", end: false },
  { label: "비용", to: "/freight/expenses", end: false },
  { label: "내역", to: "/freight/history", end: false },
];

export const loader = async ({ request }: Route.LoaderArgs) => {
  const { client } = makeSSRClient(request);
  await getLoggedInUserId(client);
};

export default function FreightLayout() {
  return (
    <div lang="ko" className="min-h-screen bg-[#EEF1EF] text-lg text-[#14201A] break-keep">
      <header className="bg-[#0B5F3F] px-5 py-4 text-white lg:sticky lg:top-0 lg:z-20 lg:h-16">
        <div className="mx-auto flex max-w-xl items-center justify-between lg:mx-0 lg:max-w-none">
          <p className="text-2xl font-bold">운송장부</p>
          <Link to="/" className="text-base underline underline-offset-4">
            사이트 홈
          </Link>
        </div>
      </header>
      <div className="lg:pl-56">
        <div className="mx-auto max-w-xl px-4 pt-4 pb-28 lg:max-w-6xl lg:px-8 lg:py-8">
          <Outlet />
        </div>
      </div>
      {/* 좁은 화면에서는 아래쪽 메뉴, 넓은 화면(lg)에서는 왼쪽 메뉴 */}
      <nav
        aria-label="운송장부 메뉴"
        className="fixed inset-x-0 bottom-0 z-10 border-t border-[#C9D2CD] bg-white lg:top-16 lg:right-auto lg:w-56 lg:border-t-0 lg:border-r"
      >
        <div className="mx-auto grid max-w-xl grid-cols-5 lg:grid-cols-1 lg:pt-4">
          {menus.map((menu) => (
            <NavLink
              key={menu.to}
              to={menu.to}
              end={menu.end}
              className={({ isActive }) =>
                cn(
                  "flex min-h-[70px] items-center justify-center border-t-4 border-transparent text-lg font-bold text-[#46554D] lg:min-h-14 lg:justify-start lg:border-t-0 lg:border-l-4 lg:px-5 lg:hover:bg-[#EEF1EF]",
                  isActive && "border-[#0B5F3F] text-[#0B5F3F]",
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
