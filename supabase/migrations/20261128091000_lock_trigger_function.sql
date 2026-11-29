-- handle_new_user() only runs from the auth.users trigger; nobody should call it over the API.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
