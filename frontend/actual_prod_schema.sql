--
-- PostgreSQL database dump
--

\restrict 3XkjQBgkxf8bamnngYZNP0ZlxTZT2dV34aHZvVPJqMl7h86A1MmC7b2Ag0bRl4I

-- Dumped from database version 17.6 (Debian 17.6-1.pgdg13+1)
-- Dumped by pg_dump version 17.6 (Homebrew)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: public; Type: SCHEMA; Schema: -; Owner: postgres
--

-- *not* creating schema, since initdb creates it


ALTER SCHEMA public OWNER TO postgres;

--
-- Name: SCHEMA public; Type: COMMENT; Schema: -; Owner: postgres
--

COMMENT ON SCHEMA public IS '';


--
-- Name: pg_trgm; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA public;


--
-- Name: EXTENSION pg_trgm; Type: COMMENT; Schema: -; Owner: 
--

COMMENT ON EXTENSION pg_trgm IS 'text similarity measurement and index searching based on trigrams';


--
-- Name: uuid-ossp; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA public;


--
-- Name: EXTENSION "uuid-ossp"; Type: COMMENT; Schema: -; Owner: 
--

COMMENT ON EXTENSION "uuid-ossp" IS 'generate universally unique identifiers (UUIDs)';


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: achievements; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.achievements (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    key character varying(50) NOT NULL,
    name character varying(100) NOT NULL,
    check_type character varying(30) NOT NULL,
    check_field character varying(30),
    check_value numeric(12,6) NOT NULL,
    check_operator character varying(15) DEFAULT '>='::character varying,
    sort_order integer DEFAULT 0,
    is_active boolean DEFAULT true,
    created_at timestamp with time zone DEFAULT now()
);


ALTER TABLE public.achievements OWNER TO postgres;

--
-- Name: bets; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.bets (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    match_id uuid NOT NULL,
    fighter_id uuid NOT NULL,
    team character varying(4) NOT NULL,
    volume numeric(12,6) NOT NULL,
    payout numeric(12,6) DEFAULT 0,
    tx_in character varying(88) NOT NULL,
    tx_out character varying(88),
    invalid_match boolean DEFAULT false,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT bets_payout_check CHECK ((payout >= (0)::numeric)),
    CONSTRAINT bets_team_check CHECK (((team)::text = ANY (ARRAY[('red'::character varying)::text, ('blue'::character varying)::text]))),
    CONSTRAINT bets_volume_check CHECK ((volume > (0)::numeric))
);


ALTER TABLE public.bets OWNER TO postgres;

--
-- Name: fighters; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.fighters (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name character varying(100) NOT NULL,
    nb_fight integer DEFAULT 0,
    nb_bet integer DEFAULT 0,
    win integer DEFAULT 0,
    lose integer DEFAULT 0,
    elo numeric(8,2) DEFAULT 1200.00,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT fighters_elo_check CHECK ((elo >= (0)::numeric)),
    CONSTRAINT fighters_lose_check CHECK ((lose >= 0)),
    CONSTRAINT fighters_nb_bet_check CHECK ((nb_bet >= 0)),
    CONSTRAINT fighters_nb_fight_check CHECK ((nb_fight >= 0)),
    CONSTRAINT fighters_win_check CHECK ((win >= 0))
);


ALTER TABLE public.fighters OWNER TO postgres;

--
-- Name: matches; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.matches (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    red_fighter_id uuid NOT NULL,
    blue_fighter_id uuid NOT NULL,
    winner_id uuid,
    vol_red numeric(12,6) DEFAULT 0,
    vol_blue numeric(12,6) DEFAULT 0,
    nb_bet integer DEFAULT 0,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT matches_different_fighters CHECK ((red_fighter_id <> blue_fighter_id)),
    CONSTRAINT matches_nb_bet_check CHECK ((nb_bet >= 0)),
    CONSTRAINT matches_vol_blue_check CHECK ((vol_blue >= (0)::numeric)),
    CONSTRAINT matches_vol_red_check CHECK ((vol_red >= (0)::numeric))
);


ALTER TABLE public.matches OWNER TO postgres;

--
-- Name: user_achievements; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.user_achievements (
    user_id uuid NOT NULL,
    achievement_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now()
);


ALTER TABLE public.user_achievements OWNER TO postgres;

--
-- Name: users; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.users (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    wallet character varying(44) NOT NULL,
    nb_bet integer DEFAULT 0,
    total_volume numeric(12,6) DEFAULT 0,
    total_payout numeric(12,6) DEFAULT 0,
    total_gain numeric(12,6) DEFAULT 0,
    ref_code character varying(20),
    referral_gain numeric(12,6) DEFAULT 0,
    referrer_id uuid,
    last_login timestamp with time zone DEFAULT now(),
    created_at timestamp with time zone DEFAULT now(),
    ref_count integer DEFAULT 0,
    CONSTRAINT users_nb_bet_check CHECK ((nb_bet >= 0)),
    CONSTRAINT users_referral_gain_check CHECK ((referral_gain >= (0)::numeric)),
    CONSTRAINT users_total_gain_check CHECK ((total_gain >= (0)::numeric)),
    CONSTRAINT users_total_payout_check CHECK ((total_payout >= (0)::numeric)),
    CONSTRAINT users_total_volume_check CHECK ((total_volume >= (0)::numeric))
);


ALTER TABLE public.users OWNER TO postgres;

--
-- Name: achievements achievements_key_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.achievements
    ADD CONSTRAINT achievements_key_key UNIQUE (key);


--
-- Name: achievements achievements_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.achievements
    ADD CONSTRAINT achievements_pkey PRIMARY KEY (id);


--
-- Name: bets bets_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.bets
    ADD CONSTRAINT bets_pkey PRIMARY KEY (id);


--
-- Name: fighters fighters_name_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.fighters
    ADD CONSTRAINT fighters_name_key UNIQUE (name);


--
-- Name: fighters fighters_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.fighters
    ADD CONSTRAINT fighters_pkey PRIMARY KEY (id);


--
-- Name: matches matches_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.matches
    ADD CONSTRAINT matches_pkey PRIMARY KEY (id);


--
-- Name: user_achievements user_achievements_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.user_achievements
    ADD CONSTRAINT user_achievements_pkey PRIMARY KEY (user_id, achievement_id);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: users users_ref_code_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_ref_code_key UNIQUE (ref_code);


--
-- Name: users users_wallet_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_wallet_key UNIQUE (wallet);


--
-- Name: achievements_check_type_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX achievements_check_type_idx ON public.achievements USING btree (check_type);


--
-- Name: bets_created_at_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX bets_created_at_idx ON public.bets USING btree (created_at);


--
-- Name: bets_match_id_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX bets_match_id_idx ON public.bets USING btree (match_id);


--
-- Name: bets_tx_in_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX bets_tx_in_idx ON public.bets USING btree (tx_in);


--
-- Name: bets_user_id_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX bets_user_id_idx ON public.bets USING btree (user_id);


--
-- Name: fighters_elo_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX fighters_elo_idx ON public.fighters USING btree (elo);


--
-- Name: fighters_name_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX fighters_name_idx ON public.fighters USING btree (name);


--
-- Name: matches_blue_fighter_id_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX matches_blue_fighter_id_idx ON public.matches USING btree (blue_fighter_id);


--
-- Name: matches_created_at_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX matches_created_at_idx ON public.matches USING btree (created_at);


--
-- Name: matches_red_fighter_id_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX matches_red_fighter_id_idx ON public.matches USING btree (red_fighter_id);


--
-- Name: users_ref_code_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX users_ref_code_idx ON public.users USING btree (ref_code);


--
-- Name: users_referrer_id_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX users_referrer_id_idx ON public.users USING btree (referrer_id);


--
-- Name: users_wallet_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX users_wallet_idx ON public.users USING btree (wallet);


--
-- Name: bets bets_fighter_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.bets
    ADD CONSTRAINT bets_fighter_id_fkey FOREIGN KEY (fighter_id) REFERENCES public.fighters(id);


--
-- Name: bets bets_match_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.bets
    ADD CONSTRAINT bets_match_id_fkey FOREIGN KEY (match_id) REFERENCES public.matches(id);


--
-- Name: bets bets_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.bets
    ADD CONSTRAINT bets_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: matches matches_blue_fighter_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.matches
    ADD CONSTRAINT matches_blue_fighter_id_fkey FOREIGN KEY (blue_fighter_id) REFERENCES public.fighters(id);


--
-- Name: matches matches_red_fighter_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.matches
    ADD CONSTRAINT matches_red_fighter_id_fkey FOREIGN KEY (red_fighter_id) REFERENCES public.fighters(id);


--
-- Name: matches matches_winner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.matches
    ADD CONSTRAINT matches_winner_id_fkey FOREIGN KEY (winner_id) REFERENCES public.fighters(id);


--
-- Name: user_achievements user_achievements_achievement_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.user_achievements
    ADD CONSTRAINT user_achievements_achievement_id_fkey FOREIGN KEY (achievement_id) REFERENCES public.achievements(id) ON DELETE CASCADE;


--
-- Name: user_achievements user_achievements_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.user_achievements
    ADD CONSTRAINT user_achievements_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: users users_referrer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_referrer_id_fkey FOREIGN KEY (referrer_id) REFERENCES public.users(id);


--
-- Name: SCHEMA public; Type: ACL; Schema: -; Owner: postgres
--

REVOKE USAGE ON SCHEMA public FROM PUBLIC;
GRANT ALL ON SCHEMA public TO PUBLIC;


--
-- PostgreSQL database dump complete
--

\unrestrict 3XkjQBgkxf8bamnngYZNP0ZlxTZT2dV34aHZvVPJqMl7h86A1MmC7b2Ag0bRl4I

