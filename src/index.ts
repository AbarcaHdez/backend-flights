import 'dotenv/config'
import { readFileSync } from 'node:fs'
import express, { type Request, type Response } from 'express'
import cors from 'cors'
import axios from 'axios'

type Airport = {
    name: string
    city: string
    country: string
    iata: string
}

type Layover = {
    id: string
    name: string
    duration: number
    overnight?: boolean
}

type FlightResult = {
    layovers?: Layover[]
    [key: string]: unknown
}

type FlightsApiData = {
    best_flights?: FlightResult[]
    other_flights?: FlightResult[]
    [key: string]: unknown
}

const airports: Airport[] = JSON.parse(readFileSync(new URL('../data/airports.json', import.meta.url), 'utf-8'))
const usAirportIds = new Set(
    airports.filter((airport) => airport.country === 'US').map((airport) => airport.iata)
)

function hasUsLayover(flight: FlightResult) {
    return (flight.layovers ?? []).some((layover) => usAirportIds.has(layover.id))
}

function excludeUsLayovers(data: FlightsApiData): FlightsApiData {
    return {
        ...data,
        best_flights: data.best_flights?.filter((flight) => !hasUsLayover(flight)),
        other_flights: data.other_flights?.filter((flight) => !hasUsLayover(flight))
    }
}

const app = express()
const PORT = process.env.PORT || 5000

app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }))

app.get('/api/flights', async (req: Request, res: Response) => {
    const { departure_id, arrival_id, outbound_date } = req.query

    if (!departure_id || !arrival_id || !outbound_date) {
        return res.status(400).json({ error: 'Faltan parámetros: departure_id, arrival_id, outbound_date' })
    }

    try {
        const { data } = await axios.get<FlightsApiData>('https://serpapi.com/search.json', {
            params: {
                engine: 'google_flights',
                departure_id,
                arrival_id,
                outbound_date,
                type: '2',
                currency: 'MXN',
                hl: 'es',
                gl: 'mx',
                api_key: process.env.SERPAPI_KEY
            }
        })
        res.json(excludeUsLayovers(data))
    } catch (error) {
        const err = error as { response?: { data?: unknown; status?: number }; message?: string }
        console.error(err.response?.data ?? err.message)
        res.status(err.response?.status ?? 500).json({ error: 'Error al consultar SerpApi' })
    }
})

app.listen(PORT, () => console.log(`Servidor escuchando en http://localhost:${PORT}`))
